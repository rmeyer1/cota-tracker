import { Crosshair, Route as RouteIcon, X } from "lucide-react";
import type { VehicleDetail } from "@/domain/vehicleDetail";
import type { NextStopRow } from "@/domain/stopEta";
import { RouteBadge } from "./RouteBadge";
import { NextStopsTimeline } from "./NextStopsTimeline";

interface VehicleDetailCardProps {
  detail: VehicleDetail;
  following: boolean;
  nextStops: NextStopRow[];
  nowMs: number;
  onFollow: () => void;
  onWholeLine: () => void;
  onClose: () => void;
}

/** Focused vehicle card; absent status/speed are omitted rather than defaulted. */
export function VehicleDetailCard(props: VehicleDetailCardProps) {
  const { detail } = props;
  return (
    <section
      className="flex min-h-0 flex-col gap-2 p-3 hud-glass-strong"
      aria-label={`Vehicle ${detail.vehicleId} details`}
      data-testid="vehicle-detail-card"
    >
      <VehicleCardHeader detail={detail} following={props.following} onClose={props.onClose} />
      <VehicleMetaRows detail={detail} />
      <VehicleActions
        following={props.following}
        onFollow={props.onFollow}
        onWholeLine={props.onWholeLine}
      />
      <NextStopsSection rows={props.nextStops} nowMs={props.nowMs} />
    </section>
  );
}

function VehicleCardHeader({
  detail,
  following,
  onClose,
}: {
  detail: VehicleDetail;
  following: boolean;
  onClose: () => void;
}) {
  return (
    <header className="flex shrink-0 items-start gap-2">
      <RouteBadge label={detail.routeBadge} color={detail.routeColor} />
      <div className="min-w-0 flex-1">
        <p className="hud-text-13 font-semibold truncate" data-testid="vehicle-headsign">
          {detail.headsign ?? `Vehicle ${detail.vehicleId}`}
        </p>
        <p className="hud-text-10 hud-muted hud-tnum">Vehicle {detail.vehicleId}</p>
      </div>
      <button
        type="button"
        className="hud-icon-btn shrink-0"
        onClick={onClose}
        aria-label={following ? "Stop following vehicle" : "Close vehicle details"}
        data-testid="vehicle-detail-close"
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </header>
  );
}

function VehicleMetaRows({ detail }: { detail: VehicleDetail }) {
  return (
    <dl className="grid shrink-0 grid-cols-[auto_1fr] gap-x-3 gap-y-1 hud-text-11">
      {detail.nextStop && (
        <MetaRow label="Next stop" value={detail.nextStop.stopName} testId="vehicle-next-stop" />
      )}
      {detail.status && (
        <MetaRow label="Status" value={detail.status.label} testId="vehicle-status" />
      )}
      {detail.speedMph !== null && (
        <MetaRow label="Speed" value={`${detail.speedMph} mph`} testId="vehicle-speed" />
      )}
      {detail.fixAge && (
        <MetaRow label="Fix age" value={detail.fixAge.label} testId="vehicle-fix-age" />
      )}
    </dl>
  );
}

function MetaRow({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <>
      <dt className="hud-muted shrink-0">{label}</dt>
      <dd className="min-w-0 truncate hud-tnum" data-testid={testId}>
        {value}
      </dd>
    </>
  );
}

function VehicleActions({
  following,
  onFollow,
  onWholeLine,
}: {
  following: boolean;
  onFollow: () => void;
  onWholeLine: () => void;
}) {
  return (
    <div className="flex shrink-0 gap-1.5">
      <button
        type="button"
        className="hud-icon-btn flex-1 hud-focus"
        aria-pressed={following}
        onClick={onFollow}
        data-testid="vehicle-follow"
      >
        <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
        {following ? "Following" : "Follow"}
      </button>
      <button
        type="button"
        className="hud-icon-btn flex-1 hud-focus"
        onClick={onWholeLine}
        data-testid="vehicle-whole-line"
      >
        <RouteIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Whole line
      </button>
    </div>
  );
}

function NextStopsSection({ rows, nowMs }: { rows: NextStopRow[]; nowMs: number }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h3 className="hud-text-10 hud-muted font-semibold uppercase tracking-[var(--tracking-label)] mb-1 shrink-0">
        Next stops
      </h3>
      <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1">
        <NextStopsTimeline rows={rows} nowMs={nowMs} testId="vehicle-next-stops" />
      </div>
    </div>
  );
}
