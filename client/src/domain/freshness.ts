export const STALE_AFTER_SECONDS = 90;

export type FreshnessState = "live" | "stale";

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

/** Freshness is derived from the upstream feed time, never client receipt time. */
export function computeFreshness(
  feedTimeMs: number | null | undefined,
  nowMs: number
): Freshness | null {
  if (!feedTimeMs || feedTimeMs <= 0) return null;
  const ageSeconds = Math.max(0, Math.floor((nowMs - feedTimeMs) / 1000));
  const state: FreshnessState = ageSeconds <= STALE_AFTER_SECONDS ? "live" : "stale";
  const updatedText = formatAge(ageSeconds);
  const prefix = state === "live" ? "Live" : "Stale";
  return {
    ageSeconds,
    state,
    updatedText,
    label: `${prefix} · updated ${updatedText}`,
  };
}
