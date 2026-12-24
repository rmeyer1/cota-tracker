import { GTFS_URL } from "./paths";

export interface UpstreamProbe {
  etag: string | null;
  lastModified: string | null;
  notModified?: boolean;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

function conditionalHeaders(previous: UpstreamProbe | null): Record<string, string> {
  const headers: Record<string, string> = {};
  if (previous?.etag) headers["If-None-Match"] = previous.etag;
  if (previous?.lastModified) headers["If-Modified-Since"] = previous.lastModified;
  return headers;
}

function isNotModified(response: Response): boolean {
  return response.status === 304;
}

function isHeadRejected(response: Response): boolean {
  return response.status === 405 || response.status === 501;
}

function readProbe(response: Response, previous: UpstreamProbe | null): UpstreamProbe {
  if (isNotModified(response)) {
    return {
      etag: previous?.etag ?? null,
      lastModified: previous?.lastModified ?? null,
      notModified: true,
    };
  }
  return {
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
    notModified: false,
  };
}

async function fetchWithHeadFallback(
  fetchImpl: FetchLike,
  url: string,
  headers: Record<string, string>,
): Promise<Response> {
  const response = await fetchImpl(url, { method: "HEAD", headers });
  if (!isHeadRejected(response)) return response;
  // Some CDNs reject HEAD; fall back to a conditional GET without buffering the feed.
  const getResponse = await fetchImpl(url, { method: "GET", headers });
  void getResponse.body?.cancel().catch(() => {});
  return getResponse;
}

/**
 * HEADs the upstream GTFS zip and reports its ETag / Last-Modified. Sends
 * If-None-Match / If-Modified-Since when previous markers are known so an
 * unchanged feed returns 304 instead of a full transfer.
 */
export async function probeUpstreamGtfs(
  previous: UpstreamProbe | null,
  fetchImpl: FetchLike = fetch,
  url: string = GTFS_URL,
): Promise<UpstreamProbe> {
  const response = await fetchWithHeadFallback(fetchImpl, url, conditionalHeaders(previous));
  if (!isNotModified(response) && !response.ok) {
    throw new Error(`GTFS probe failed: ${response.status}`);
  }
  return readProbe(response, previous);
}
