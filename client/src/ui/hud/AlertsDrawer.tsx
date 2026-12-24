import { X } from "lucide-react";
import type { HudAlert } from "./types";
import { AlertList } from "./AlertList";

interface AlertsDrawerProps {
  open: boolean;
  alerts: HudAlert[];
  onDismiss: (id: string) => void;
  onClose: () => void;
}

/** Desktop alerts drawer floating above the bottom pill bar. */
export function AlertsDrawer({ open, alerts, onDismiss, onClose }: AlertsDrawerProps) {
  if (!open) return null;

  return (
    <section
      className="hidden md:block fixed z-[1050] left-1/2 -translate-x-1/2 w-[min(420px,calc(100vw-24px))] p-3 hud-glass-strong hud-popover"
      style={{
        bottom:
          "calc(var(--space-5) + var(--hud-pill-h) + var(--safe-bottom))",
      }}
      role="dialog"
      aria-label={`${alerts.length} active service alerts`}
      data-testid="alerts-drawer"
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <h2 className="hud-text-13 font-semibold">Service alerts</h2>
          <span className="hud-chip hud-tnum" data-testid="alerts-count">
            {alerts.length}
          </span>
        </div>
        <button
          type="button"
          className="hud-icon-btn !h-6 !min-w-6"
          onClick={onClose}
          aria-label="Close alerts"
          data-testid="alerts-close"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[min(50dvh,420px)] overflow-y-auto hud-scroll pr-1">
        <AlertList alerts={alerts} onDismiss={onDismiss} />
      </div>
    </section>
  );
}
