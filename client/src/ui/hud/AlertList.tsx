import { AlertTriangle, X } from "lucide-react";
import type { HudAlert } from "./types";
import { RouteBadge } from "./RouteBadge";

interface AlertListProps {
  alerts: HudAlert[];
  onDismiss: (id: string) => void;
}

const EFFECT_LABELS: Record<string, string> = {
  NO_SERVICE: "No service",
  REDUCED_SERVICE: "Reduced",
  SIGNIFICANT_DELAYS: "Delays",
  DETOUR: "Detour",
  MODIFIED_SERVICE: "Modified",
  ADDITIONAL_SERVICE: "Extra",
  STOP_MOVED: "Stop moved",
};

function effectClass(effect: string): string {
  if (effect === "NO_SERVICE") return "hud-danger";
  if (effect === "SIGNIFICANT_DELAYS" || effect === "DETOUR") return "hud-warn";
  return "hud-muted";
}

export function AlertList({ alerts, onDismiss }: AlertListProps) {
  if (alerts.length === 0) {
    return (
      <p className="hud-text-12 hud-muted py-4" data-testid="alerts-empty">
        No active service alerts.
      </p>
    );
  }

  return (
    <ul className="space-y-2" data-testid="alerts-list">
      {alerts.map((alert) => (
        <AlertRow key={alert.id} alert={alert} onDismiss={onDismiss} />
      ))}
    </ul>
  );
}

function AlertRow({ alert, onDismiss }: { alert: HudAlert; onDismiss: (id: string) => void }) {
  const tone = effectClass(alert.effect);
  return (
    <li className="rounded-[var(--r-sm)] p-2.5 hud-row" data-testid={`alert-${alert.id}`}>
      <div className="flex items-start gap-2">
        <AlertTriangle className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${tone}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <AlertMeta alert={alert} tone={tone} />
          <p className="hud-text-12 leading-snug">
            {alert.headerText || alert.descriptionText}
          </p>
          {alert.headerText && alert.descriptionText && (
            <p className="hud-text-11 hud-muted mt-0.5 leading-snug">
              {alert.descriptionText}
            </p>
          )}
        </div>
        <button
          type="button"
          className="hud-icon-btn !h-6 !min-w-6 shrink-0"
          onClick={() => onDismiss(alert.id)}
          aria-label="Dismiss alert"
          data-testid={`dismiss-alert-${alert.id}`}
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

function AlertMeta({ alert, tone }: { alert: HudAlert; tone: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 mb-1">
      <span className={`hud-chip ${tone}`}>{EFFECT_LABELS[alert.effect] ?? alert.effect}</span>
      {alert.routeIds.slice(0, 5).map((id, index) => (
        <RouteBadge
          key={`${id}-${index}`}
          label={id.replace(/^0+/, "") || id}
          color={null}
          size="sm"
        />
      ))}
    </div>
  );
}
