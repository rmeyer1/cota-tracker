import { useMemo } from "react";
import type { VehiclesSnapshotV2 } from "@shared/contract";
import type { Route } from "./useTrackerData";
import type { StaticAssetsState } from "./useStaticAssets";
import { buildVehicleDetail, type VehicleDetail } from "@/domain/vehicleDetail";
import { stopSearchSources } from "@/domain/searchSources";
import { countVehiclesByRoute, totalVehicles } from "@/domain/vehicleFilter";
import type { SearchStopSource } from "@/domain/search";

export interface TrackerDerived {
  vehicleCounts: Record<string, number>;
  vehicleTotal: number;
  selectedDetail: VehicleDetail | null;
  stopSources: SearchStopSource[];
}

function detailFor(
  snapshot: VehiclesSnapshotV2 | null,
  vehicleId: string | null,
  routes: Route[],
  assets: StaticAssetsState
): VehicleDetail | null {
  if (!snapshot || !vehicleId) return null;
  const fix = snapshot.vehicles.find((candidate) => candidate.id === vehicleId) ?? null;
  if (!fix) return null;
  return buildVehicleDetail({
    fix,
    routes,
    tripMap: assets.trips?.trips ?? null,
    stops: assets.stops?.stops ?? null,
    referenceTimeMs: snapshot.serverTime || Date.now(),
  });
}

/** Derived vehicle counts, selected-vehicle detail and stop search index. */
export function useTrackerDerived(
  snapshot: VehiclesSnapshotV2 | null,
  selectedVehicleId: string | null,
  routes: Route[],
  assets: StaticAssetsState
): TrackerDerived {
  const vehicleCounts = useMemo(() => countVehiclesByRoute(snapshot), [snapshot]);
  const vehicleTotal = useMemo(() => totalVehicles(snapshot), [snapshot]);
  const selectedDetail = useMemo(
    () => detailFor(snapshot, selectedVehicleId, routes, assets),
    [snapshot, selectedVehicleId, routes, assets]
  );
  const stopSources = useMemo(() => stopSearchSources(assets.stops), [assets.stops]);
  return { vehicleCounts, vehicleTotal, selectedDetail, stopSources };
}
