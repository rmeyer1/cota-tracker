import type { UpstreamProbe } from "./upstream";
import type { StaticFeedDates } from "./rows";

export type StaticDecision =
  | "up-to-date"
  | "probe-unavailable"
  | "provenance-unknown"
  | "upstream-changed"
  | "feed-expired";

export interface FreshnessInput {
  /** Upstream probe recorded when the local GTFS files were last loaded, if any. */
  marker: UpstreamProbe | null;
  /** Live upstream probe for the GTFS zip, or null when the probe failed. */
  upstream: UpstreamProbe | null;
  feedDates: StaticFeedDates;
  nowMs: number;
}

export interface FreshnessVerdict {
  decision: StaticDecision;
  needsRefresh: boolean;
  feedExpired: boolean;
}

/** UTC midnight (ms) of a GTFS YYYYMMDD date, or null when absent/invalid. */
export function parseGtfsDateMs(value: string | null | undefined): number | null {
  const text = (value ?? "").trim();
  if (!/^\d{8}$/.test(text)) return null;
  const ms = Date.UTC(Number(text.slice(0, 4)), Number(text.slice(4, 6)) - 1, Number(text.slice(6, 8)));
  return Number.isFinite(ms) ? ms : null;
}

/** True once server time is past the end of feed_end_date's service day. */
export function isFeedExpired(feedDates: StaticFeedDates, nowMs: number): boolean {
  const endMs = parseGtfsDateMs(feedDates.feedEndDate);
  if (endMs === null) return false;
  return nowMs >= endMs + 24 * 60 * 60 * 1000;
}

function hasProbe(probe: UpstreamProbe): boolean {
  return Boolean(probe.etag || probe.lastModified);
}

function probeFieldChanged(previous: string | null, next: string | null): boolean {
  return Boolean(previous && next && previous !== next);
}

function probeDiffers(marker: UpstreamProbe, upstream: UpstreamProbe): boolean {
  if (upstream.notModified) return false;
  if (probeFieldChanged(marker.etag, upstream.etag)) return true;
  if (probeFieldChanged(marker.lastModified, upstream.lastModified)) return true;
  return !hasProbe(marker) && hasProbe(upstream);
}

/**
 * Decides whether local static files must be re-fetched. Expired service
 * dates, a changed upstream zip probe, or unknown provenance (no persisted
 * marker for the local files) all make local files untrustworthy to match the
 * live realtime feed's trip ids.
 */
export function evaluateFreshness(input: FreshnessInput): FreshnessVerdict {
  const feedExpired = isFeedExpired(input.feedDates, input.nowMs);
  if (feedExpired) return { decision: "feed-expired", needsRefresh: true, feedExpired };
  if (!input.upstream) {
    return { decision: "probe-unavailable", needsRefresh: false, feedExpired };
  }
  if (!input.marker) {
    return { decision: "provenance-unknown", needsRefresh: true, feedExpired };
  }
  if (probeDiffers(input.marker, input.upstream)) {
    return { decision: "upstream-changed", needsRefresh: true, feedExpired };
  }
  return { decision: "up-to-date", needsRefresh: false, feedExpired };
}
