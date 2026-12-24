import type { Freshness } from "@/domain/freshness";

interface FreshnessPillProps {
  freshness: Freshness | null;
  testId?: string;
}

function pillView(freshness: Freshness | null) {
  if (!freshness) {
    return { state: "stale", text: "Waiting for feed", label: "Waiting for feed" };
  }
  return {
    state: freshness.state,
    text: freshness.label,
    label: freshness.label,
  };
}

function dotColor(state: string): string {
  if (state === "live") return "var(--hud-ok)";
  if (state === "offline") return "var(--hud-danger)";
  return "var(--hud-warn)";
}

/** Renders feed-time freshness: Live, Stale or Offline with the last feed age. */
export function FreshnessPill({ freshness, testId }: FreshnessPillProps) {
  const view = pillView(freshness);
  const live = view.state === "live";

  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap hud-text-11"
      data-testid={testId ?? "freshness-pill"}
      data-state={view.state}
      aria-live="polite"
      title={view.label}
    >
      <span
        className={`inline-block h-2 w-2 shrink-0 rounded-full ${live ? "animate-pulse-dot" : ""}`}
        style={{ backgroundColor: dotColor(view.state) }}
        aria-hidden="true"
      />
      <span className="hud-tnum truncate">{view.text}</span>
    </span>
  );
}
