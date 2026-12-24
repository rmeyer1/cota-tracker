/**
 * Feed-change detection for upstream GTFS-RT snapshots.
 *
 * Upstream marks each revision with a FeedHeader timestamp (whole seconds) and
 * usually an ETag. A payload that is not newer than the cached one is skipped
 * so identical polls do not trigger cache writes or WS rebroadcasts.
 */

export interface FeedMarker {
  /** Upstream FeedHeader.timestamp in whole seconds (0 when absent). */
  feedTime: number;
  /** Upstream ETag from the latest 200 response, if any. */
  etag: string | null;
}

export interface FeedSnapshot<T> extends FeedMarker {
  items: T[];
}

export interface FeedUpdate<T> {
  items: T[];
  feedTime: number;
  etag: string | null;
}

export interface FeedCache<T> {
  /** Latest accepted snapshot, or null before the first accepted fetch. */
  current(): FeedSnapshot<T> | null;
  /** Conditional request headers for the next upstream poll. */
  conditionalHeaders(): Record<string, string>;
  /** Stores the snapshot only when it is newer than the cached one. */
  accept(update: FeedUpdate<T>): boolean;
  /** Records a new ETag observed on a 304 without changing the snapshot. */
  noteNotModified(etag?: string | null): void;
}

/** Reads a GTFS-RT FeedHeader.timestamp, accepting protobuf number or Long values. */
export function readFeedTime(header: { timestamp?: unknown } | null | undefined): number {
  const raw = header?.timestamp;
  if (raw == null) return 0;
  const value =
    typeof raw === "object" && typeof (raw as { toNumber?: unknown }).toNumber === "function"
      ? (raw as { toNumber(): number }).toNumber()
      : Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/**
 * True when `next` represents a new feed revision. A duplicate or older
 * feedTime is skipped; when upstream omits timestamps, an ETag change is used.
 */
export function isNewerFeed(previous: FeedMarker | null, next: FeedMarker): boolean {
  if (!previous) return true;
  if (previous.feedTime > 0) {
    // Never let a response without a header timestamp regress a known feed time.
    return next.feedTime > previous.feedTime;
  }
  if (next.feedTime > 0) return true;
  if (next.etag || previous.etag) return next.etag !== previous.etag;
  // Neither timestamp nor ETag is available, so change cannot be detected.
  return true;
}

function normalizeFeedTime(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

export function createFeedCache<T>(): FeedCache<T> {
  let snapshot: FeedSnapshot<T> | null = null;

  return {
    current: () => snapshot,

    conditionalHeaders(): Record<string, string> {
      const headers: Record<string, string> = {};
      if (snapshot?.etag) headers["If-None-Match"] = snapshot.etag;
      return headers;
    },

    accept(update) {
      const incoming: FeedMarker = {
        feedTime: normalizeFeedTime(update.feedTime),
        etag: update.etag,
      };
      if (!isNewerFeed(snapshot, incoming)) {
        if (snapshot && incoming.etag && incoming.etag !== snapshot.etag) {
          snapshot = { ...snapshot, etag: incoming.etag };
        }
        return false;
      }
      snapshot = { items: update.items, feedTime: incoming.feedTime, etag: incoming.etag };
      return true;
    },

    noteNotModified(etag) {
      if (snapshot && etag && etag !== snapshot.etag) {
        snapshot = { ...snapshot, etag };
      }
    },
  };
}
