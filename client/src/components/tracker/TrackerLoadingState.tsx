import { RefreshCw } from "lucide-react";

interface TrackerLoadingStateProps {
  vehicleCount: number;
}

export function TrackerLoadingState({ vehicleCount }: TrackerLoadingStateProps) {
  return (
    <div
      className="flex h-full w-full items-center justify-center"
      style={{ background: "var(--hud-map-bg)" }}
      data-testid="tracker-loading"
    >
      <div className="p-5 text-center hud-glass" style={{ borderRadius: "var(--r)" }}>
        <RefreshCw
          className="mx-auto mb-2 h-5 w-5 animate-spin hud-accent"
          aria-hidden="true"
        />
        <p className="hud-text-13 font-semibold">Loading COTA data…</p>
        <p className="hud-text-11 hud-muted mt-1">
          {vehicleCount > 0
            ? "Updating vehicle positions…"
            : "Downloading routes and real-time positions"}
        </p>
      </div>
    </div>
  );
}
