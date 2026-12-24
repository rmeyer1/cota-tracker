export const STALE_AFTER_SECONDS = 90;

export type FreshnessState = "live" | "stale" | "offline";

export interface Freshness {
  ageSeconds: number;
  state: FreshnessState;
  updatedText: string;
  label: string;
}

export function formatAge(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  if (safe < 60) return `${safe}s ago`;
  if (safe < 3600) return `${Math.floor(safe / 60)}m ago`;
  return `${Math.floor(safe / 3600)}h ago`;
}

function offlineFreshness(
  feedTimeMs: number | null | undefined,
  nowMs: number
): Freshness {
  const ageSeconds =
    feedTimeMs && feedTimeMs > 0
      ? Math.max(0, Math.floor((nowMs - feedTimeMs) / 1000))
      : 0;
  const updatedText = feedTimeMs && feedTimeMs > 0 ? formatAge(ageSeconds) : "";
  return {
    ageSeconds,
    state: "offline",
    updatedText,
    label: updatedText ? `Offline · updated ${updatedText}` : "Offline",
  };
}

/** Freshness is derived from upstream feed time, never client receipt time. */
export function computeFreshness(
  feedTimeMs: number | null | undefined,
  nowMs: number,
  connectionState?: FreshnessState
): Freshness | null {
  if (connectionState === "offline") return offlineFreshness(feedTimeMs, nowMs);
  if (!feedTimeMs || feedTimeMs <= 0) return null;
  const ageSeconds = Math.max(0, Math.floor((nowMs - feedTimeMs) / 1000));
  const derived: FreshnessState = ageSeconds <= STALE_AFTER_SECONDS ? "live" : "stale";
  const state = connectionState ?? derived;
  const updatedText = formatAge(ageSeconds);
  const prefix = state === "live" ? "Live" : "Stale";
  return {
    ageSeconds,
    state,
    updatedText,
    label: `${prefix} · updated ${updatedText}`,
  };
}
