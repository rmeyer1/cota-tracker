import { readFeedTime, type FeedCache, type FeedUpdate } from "./feedCache";

export interface DecodedFeed<T> {
  header: unknown;
  items: T[];
}

export interface FeedPollerOptions<T> {
  url: string;
  cache: FeedCache<T>;
  decode: (buffer: Buffer) => DecodedFeed<T>;
  fetchImpl?: typeof fetch;
  onUpdate?: (update: FeedUpdate<T>) => Promise<void> | void;
  log?: (message: string) => void;
}

export type PollResult<T> =
  | { status: "updated"; feedTime: number; items: T[] }
  | { status: "unchanged"; reason: "not-modified" | "duplicate" }
  | { status: "failed"; reason: string };

export interface FeedPoller<T> {
  cache: FeedCache<T>;
  poll(): Promise<PollResult<T>>;
}

function failed(reason: string): { status: "failed"; reason: string } {
  return { status: "failed", reason };
}

async function applyUpdate<T>(
  options: FeedPollerOptions<T>,
  update: FeedUpdate<T>,
): Promise<void> {
  try {
    await options.onUpdate?.(update);
  } catch (err) {
    options.log?.(`[GTFS-RT] Update handler failed: ${(err as Error).message}`);
  }
}

function responseEtag(response: Response): string | null {
  try {
    return response.headers?.get?.("etag") ?? null;
  } catch {
    return null;
  }
}

function requestHeaders(cache: FeedCache<unknown>): Record<string, string> {
  return cache.conditionalHeaders();
}

async function fetchFeed(
  options: FeedPollerOptions<unknown>,
): Promise<Response> {
  const fetcher = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const headers = requestHeaders(options.cache);
  if (Object.keys(headers).length === 0) return fetcher(options.url);
  return fetcher(options.url, { headers });
}

/**
 * Polls a GTFS-RT feed with conditional requests and emits updates only when
 * the feed header timestamp (or ETag, when timestamps are absent) is newer.
 * Unchanged or 304 responses never invoke `onUpdate`, so callers skip cache
 * writes and WS rebroadcasts.
 */
export function createFeedPoller<T>(
  options: FeedPollerOptions<T>,
): FeedPoller<T> {
  async function poll(): Promise<PollResult<T>> {
    let response: Response;
    try {
      response = await fetchFeed(options as FeedPollerOptions<unknown>);
    } catch (err) {
      return failed((err as Error).message);
    }

    if (response.status === 304) {
      options.cache.noteNotModified(responseEtag(response));
      return { status: "unchanged", reason: "not-modified" };
    }
    if (!response.ok) return failed(`HTTP ${response.status}`);

    let decoded: DecodedFeed<T>;
    try {
      decoded = options.decode(Buffer.from(await response.arrayBuffer()));
    } catch (err) {
      return failed((err as Error).message);
    }

    const update: FeedUpdate<T> = {
      items: decoded.items,
      feedTime: readFeedTime(decoded.header as { timestamp?: unknown }),
      etag: responseEtag(response),
    };
    if (!options.cache.accept(update)) return { status: "unchanged", reason: "duplicate" };
    await applyUpdate(options, update);
    return { status: "updated", feedTime: update.feedTime, items: update.items };
  }

  return { cache: options.cache, poll };
}
