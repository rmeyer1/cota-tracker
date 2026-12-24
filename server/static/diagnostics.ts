import type { RawVehiclePosition } from "../gtfs-realtime-types";
import { getRawVehicles } from "../cache/liveState";
import { describeShapeResolution, type ShapeResolutionStats } from "../v2/resolution";
import { isFeedExpired } from "./freshness";
import { staticBundles, type StaticBundleStore } from "./store";
import type { StaticFeedDates } from "./rows";

export interface StaticStatusDiagnostics {
  loaded: boolean;
  staticVersion: string | null;
  tripCount: number;
  shapeCount: number;
  routeCount: number;
  feedStartDate: string | null;
  feedEndDate: string | null;
  feedExpired: boolean;
  shapeResolution: ShapeResolutionStats;
}

function countKeys(record: Record<string, unknown> | undefined): number {
  return record ? Object.keys(record).length : 0;
}

export function describeStaticStatus(
  store: StaticBundleStore,
  rawVehicles: RawVehiclePosition[],
  nowMs: number,
): StaticStatusDiagnostics {
  const bundle = store.current();
  const feedDates: StaticFeedDates = bundle?.feedDates ?? {
    feedStartDate: null,
    feedEndDate: null,
  };
  return {
    loaded: bundle !== null,
    staticVersion: bundle?.staticVersion ?? null,
    tripCount: countKeys(bundle?.trips.trips),
    shapeCount: countKeys(bundle?.shapes.shapes),
    routeCount: countKeys(bundle?.shapes.routeShapes),
    feedStartDate: feedDates.feedStartDate,
    feedEndDate: feedDates.feedEndDate,
    feedExpired: isFeedExpired(feedDates, nowMs),
    shapeResolution: describeShapeResolution(rawVehicles, bundle),
  };
}

/** Default /api/status provider over the in-memory bundles and raw vehicles. */
export function currentStaticStatus(nowMs: number = Date.now()): StaticStatusDiagnostics {
  return describeStaticStatus(staticBundles, getRawVehicles(), nowMs);
}
