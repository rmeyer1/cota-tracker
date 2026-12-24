/** Feed and WebSocket diagnostics shared by /api/status. */

export const FEED_STALE_AFTER_MS = 90_000;

export interface FeedDiagnostics {
  /** Upstream `feedTime` in epoch seconds, or null before the first accepted feed. */
  feedTime: number | null;
  feedAgeMs: number | null;
  feedAgeSeconds: number | null;
  staleAfterMs: number;
  fresh: boolean | null;
}

export interface WsSource {
  available: boolean;
  clientCount: number;
}

export interface WsDiagnostics extends WsSource {
  v2Available: boolean;
  v2ClientCount: number;
  totalClientCount: number;
}

/** Describes feed freshness from the upstream feed time (ms), never receipt time. */
export function describeFeed(feedTimeMs: number, nowMs: number = Date.now()): FeedDiagnostics {
  if (!Number.isFinite(feedTimeMs) || feedTimeMs <= 0) {
    return {
      feedTime: null,
      feedAgeMs: null,
      feedAgeSeconds: null,
      staleAfterMs: FEED_STALE_AFTER_MS,
      fresh: null,
    };
  }
  const ageMs = Math.max(0, nowMs - feedTimeMs);
  return {
    feedTime: Math.floor(feedTimeMs / 1000),
    feedAgeMs: ageMs,
    feedAgeSeconds: Math.floor(ageMs / 1000),
    staleAfterMs: FEED_STALE_AFTER_MS,
    fresh: ageMs <= FEED_STALE_AFTER_MS,
  };
}

/** Combines legacy /ws/vehicles and /ws/v2/vehicles connection counts. */
export function describeWs(v1: WsSource, v2: WsSource): WsDiagnostics {
  return {
    available: v1.available,
    clientCount: v1.clientCount,
    v2Available: v2.available,
    v2ClientCount: v2.clientCount,
    totalClientCount: v1.clientCount + v2.clientCount,
  };
}
