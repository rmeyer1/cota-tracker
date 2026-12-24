import { useMemo } from "react";
import type { StopBundleV2, TripMapV2 } from "@shared/contract";
import type { VehicleDetail } from "@/domain/vehicleDetail";
import { buildNextStops } from "@/domain/stopEta";
import { buildStopEtaTimeline } from "@/domain/stopEta";
import type { Route } from "@/hooks/useTrackerData";
import { useAllTripUpdates, useStopEtas, useTripUpdates } from "@/hooks/useRealtimeV2";
import { VehicleDetailCard } from "@/ui/hud/VehicleDetailCard";
import { StopEtaCard } from "@/ui/hud/StopEtaCard";
import type { SelectedStop } from "@/hooks/useTrackerController";

interface TrackerDetailDockProps {
  detail: VehicleDetail | null;
  following: boolean;
  selectedStop: SelectedStop | null;
  routes: Route[];
  stopBundle: StopBundleV2 | null;
  tripMap: TripMapV2 | null;
  nowMs: number;
  onFollow: () => void;
  onWholeLine: () => void;
  onCloseVehicle: () => void;
  onCloseStop: () => void;
}

function routeLabel(routes: Route[], routeId: string): string {
  return routes.find((route) => route.routeId === routeId)?.routeShortName ?? routeId;
}

function routeColor(routes: Route[], routeId: string): string | null {
  return routes.find((route) => route.routeId === routeId)?.routeColor ?? null;
}

/** Floating vehicle detail and stop arrival cards, shared by desktop and mobile. */
export function TrackerDetailDock(props: TrackerDetailDockProps) {
  if (!props.detail && !props.selectedStop) return null;
  return (
    <div
      className="fixed z-[980] right-[calc(var(--space-3)+var(--safe-right))] bottom-[calc(var(--hud-sheet-peek-h)+var(--space-3)+var(--safe-bottom))] w-[min(320px,calc(100vw-24px))] md:top-[calc(var(--space-3)+var(--safe-top))] md:bottom-auto md:w-[300px] flex min-h-0 flex-col hud-detail-max"
      data-testid="detail-dock"
    >
      {props.detail ? (
        <VehicleSection {...props} detail={props.detail} />
      ) : props.selectedStop ? (
        <StopSection {...props} selectedStop={props.selectedStop} />
      ) : null}
    </div>
  );
}

function VehicleSection(
  props: TrackerDetailDockProps & { detail: VehicleDetail }
) {
  const { detail } = props;
  const tripQuery = useTripUpdates(detail.tripId);
  const nextStops = useMemo(
    () =>
      buildNextStops({
        feed: tripQuery.data,
        tripId: detail.tripId,
        stops: props.stopBundle?.stops ?? null,
        afterStopSequence: detail.stopSequence,
      }),
    [tripQuery.data, detail.tripId, detail.stopSequence, props.stopBundle]
  );
  return (
    <VehicleDetailCard
      detail={detail}
      following={props.following}
      nextStops={nextStops}
      nowMs={props.nowMs}
      onFollow={props.onFollow}
      onWholeLine={props.onWholeLine}
      onClose={props.onCloseVehicle}
    />
  );
}

function StopSection(
  props: TrackerDetailDockProps & { selectedStop: SelectedStop }
) {
  const { selectedStop } = props;
  const etaQuery = useStopEtas(selectedStop.stopId);
  const updates = useAllTripUpdates(Boolean(selectedStop.stopId));
  const rows = useMemo(
    () =>
      buildStopEtaTimeline({
        stopId: selectedStop.stopId,
        etas: etaQuery.data?.etas ?? [],
        tripUpdates: updates.data ? [updates.data] : null,
        tripMap: props.tripMap,
      }).rows,
    [selectedStop.stopId, etaQuery.data, updates.data, props.tripMap]
  );
  return (
    <StopEtaCard
      stopId={selectedStop.stopId}
      stopName={props.stopBundle?.stops[selectedStop.stopId]?.stopName ?? selectedStop.stopName}
      rows={rows}
      loading={etaQuery.isLoading}
      routeColor={(routeId) => routeColor(props.routes, routeId)}
      routeLabel={(routeId) => routeLabel(props.routes, routeId)}
      nowMs={props.nowMs}
      onClose={props.onCloseStop}
    />
  );
}
