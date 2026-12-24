import { MapPin, X } from "lucide-react";
import type { StopEtaRow } from "@/domain/stopEta";
import { RouteBadge } from "./RouteBadge";

interface StopEtaCardProps {
  stopId: string;
  stopName: string | null;
  rows: StopEtaRow[];
  loading: boolean;
  routeColor: (routeId: string) => string | null;
  routeLabel: (routeId: string) => string;
  nowMs: number;
  onClose: () => void;
}

/** Stop card listing real TripUpdates arrivals; scheduled rows carry a Sched tag. */
export function StopEtaCard(props: StopEtaCardProps) {
  return (
    <section
      className="flex min-h-0 flex-col gap-2 p-3 hud-glass-strong"
      aria-label="Stop arrivals"
      data-testid="stop-eta-card"
    >
      <header className="flex shrink-0 items-start gap-2">
        <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "var(--hud-accent)" }} />
        <div className="min-w-0 flex-1">
          <p className="hud-text-13 font-semibold truncate" data-testid="stop-eta-title">
            {props.stopName ?? `Stop ${props.stopId}`}
          </p>
          <p className="hud-text-10 hud-muted hud-tnum">Stop {props.stopId}</p>
        </div>
        <button
          type="button"
          className="hud-icon-btn shrink-0"
          onClick={props.onClose}
          aria-label="Close stop arrivals"
          data-testid="stop-eta-close"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </header>
      <StopEtaBody {...props} />
    </section>
  );
}

function StopEtaBody(props: StopEtaCardProps) {
  if (props.loading) {
    return (
      <div className="space-y-1.5" aria-busy="true" data-testid="stop-eta-loading">
        <div className="h-6 rounded-[var(--r-sm)] hud-skeleton" />
        <div className="h-6 rounded-[var(--r-sm)] hud-skeleton" />
      </div>
    );
  }
  if (props.rows.length === 0) {
    return (
      <p className="hud-text-11 hud-muted py-1" data-testid="stop-eta-empty">
        No predicted arrivals for this stop.
      </p>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1">
      <ul className="space-y-1.5" data-testid="stop-eta-list">
        {props.rows.map((row) => (
          <StopEtaItem key={`${row.vehicleId}-${row.tripId}`} row={row} {...props} />
        ))}
      </ul>
    </div>
  );
}

function StopEtaItem({
  row,
  routeColor,
  routeLabel,
  nowMs,
}: StopEtaCardProps & { row: StopEtaRow }) {
  return (
    <li
      className="flex items-center justify-between gap-2 rounded-[var(--r-sm)] p-2 hud-row"
      data-testid={`stop-eta-row-${row.vehicleId}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <RouteBadge label={routeLabel(row.routeId)} color={routeColor(row.routeId)} size="sm" />
        {row.headsign && (
          <span className="hud-text-11 hud-muted truncate">{row.headsign}</span>
        )}
      </div>
      <span className="shrink-0 inline-flex items-center gap-1.5 hud-tnum">
        <span className="hud-text-12 font-semibold">
          {row.etaMinutes <= 0 ? "Now" : `${row.etaMinutes} min`}
        </span>
        {row.status === "scheduled" && (
          <span className="hud-chip" data-testid={`stop-eta-scheduled-${row.vehicleId}`}>
            Scheduled
          </span>
        )}
        <span className="sr-only">{nowMs}</span>
      </span>
    </li>
  );
}
