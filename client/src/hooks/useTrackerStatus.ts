import { useMemo } from "react";
import { selectionAnnouncement } from "@/domain/announcement";
import { deriveFeedBanners } from "@/domain/feedStatus";
import { buildVehicleList } from "@/domain/vehicleList";
import type { VehiclesSnapshotV2 } from "@shared/contract";
import type { Freshness } from "@/domain/freshness";
import type { SelectedStop } from "./useTrackerController";
import type { VehicleDetail } from "@/domain/vehicleDetail";
import type { StaticAssetsState } from "./useStaticAssets";
import type { Route } from "./useTrackerData";
import { useOnlineStatus } from "./useOnlineStatus";

interface TrackerStatusInput {
  snapshot: VehiclesSnapshotV2 | null;
  routes: Route[];
  assets: StaticAssetsState;
  freshness: Freshness | null;
  hasSnapshot: boolean;
  selectedVehicleId: string | null;
  selectedDetail: VehicleDetail | null;
  selectedStop: SelectedStop | null;
  selectedRouteIds: string[];
  errors: (string | null | undefined)[];
}

/** Derives keyboard vehicle rows, feed banners and the screen-reader announcement. */
export function useTrackerStatus(input: TrackerStatusInput) {
  const online = useOnlineStatus();
  const vehicleRows = useMemo(
    () =>
      buildVehicleList({
        snapshot: input.snapshot,
        routes: input.routes,
        tripMap: input.assets.trips?.trips ?? null,
      }),
    [input.snapshot, input.routes, input.assets.trips]
  );
  const error = input.errors.find((message): message is string => Boolean(message)) ?? null;
  const banners = useMemo(
    () =>
      deriveFeedBanners({
        freshness: input.freshness,
        vehicleCount: input.snapshot?.vehicles.length ?? 0,
        hasSnapshot: input.hasSnapshot,
        online,
        error,
      }),
    [input.freshness, input.snapshot, input.hasSnapshot, online, error]
  );
  const announcement = useMemo(
    () =>
      selectionAnnouncement({
        vehicle: input.selectedDetail,
        stop: input.selectedStop,
        selectedRouteIds: input.selectedRouteIds,
        routes: input.routes,
      }),
    [input.selectedDetail, input.selectedStop, input.selectedRouteIds, input.routes]
  );
  return { online, vehicleRows, banners, announcement };
}
