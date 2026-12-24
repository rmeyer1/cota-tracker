import type {
  EtaResponseV2,
  TripMapV2,
  TripUpdatesFeedV2,
  VehiclesSnapshotV2,
} from "../../shared/contract";
import {
  getLastFetchTime,
  getLastTripUpdatesFetchTime,
  getRawTripUpdates,
  getRawVehicles,
} from "../cache/liveState";
import type { RawTripUpdate, RawVehiclePosition } from "../gtfs-realtime-types";
import { staticBundles, type StaticBundleStore } from "../static/store";
import { buildStopEtas, buildStopServingIndex } from "./eta";
import { buildVehiclesSnapshot } from "./snapshot";
import { buildTripUpdatesFeed } from "./trip-updates";

export const UNLOADED_STATIC_VERSION = "static-unavailable";

export interface V2SourceDeps {
  store?: StaticBundleStore;
  rawVehicles?: () => RawVehiclePosition[];
  rawTripUpdates?: () => RawTripUpdate[];
  lastVehicleFetchTime?: () => number;
  lastTripUpdatesFetchTime?: () => number;
  now?: () => number;
  /** Optional static trip -> served stop ids map (e.g. stop_times). */
  servedStopIdsByTrip?: () => Record<string, string[]> | null;
}

interface ResolvedDeps {
  store: StaticBundleStore;
  rawVehicles: () => RawVehiclePosition[];
  rawTripUpdates: () => RawTripUpdate[];
  lastVehicleFetchTime: () => number;
  lastTripUpdatesFetchTime: () => number;
  now: () => number;
  servedStopIdsByTrip: () => Record<string, string[]> | null;
}

function resolveDeps(deps: V2SourceDeps): ResolvedDeps {
  const store = deps.store ?? staticBundles;
  return {
    store,
    rawVehicles: deps.rawVehicles ?? getRawVehicles,
    rawTripUpdates: deps.rawTripUpdates ?? getRawTripUpdates,
    lastVehicleFetchTime: deps.lastVehicleFetchTime ?? getLastFetchTime,
    lastTripUpdatesFetchTime: deps.lastTripUpdatesFetchTime ?? getLastTripUpdatesFetchTime,
    now: deps.now ?? Date.now,
    servedStopIdsByTrip:
      deps.servedStopIdsByTrip ?? (() => store.current()?.servedStopIdsByTrip ?? null),
  };
}

function currentStatic(deps: ResolvedDeps): {
  staticVersion: string;
  tripIndex: TripMapV2 | null;
} {
  const bundle = deps.store.current();
  return {
    staticVersion: bundle?.staticVersion ?? UNLOADED_STATIC_VERSION,
    tripIndex: bundle?.trips.trips ?? null,
  };
}

/** Viewer/caller facade over the honest raw caches plus the static trip index. */
export interface V2Source {
  snapshot(): VehiclesSnapshotV2;
  tripUpdates(filter?: { routeId?: string | null; tripId?: string | null }): TripUpdatesFeedV2;
  stopEtas(stopId: string): EtaResponseV2;
}

export function createV2Source(input: V2SourceDeps = {}): V2Source {
  const deps = resolveDeps(input);

  function snapshot(): VehiclesSnapshotV2 {
    const { staticVersion, tripIndex } = currentStatic(deps);
    return buildVehiclesSnapshot(deps.rawVehicles(), {
      feedTimeMs: deps.lastVehicleFetchTime(),
      serverTime: deps.now(),
      staticVersion,
      tripIndex,
    });
  }

  function tripUpdates(
    filter: { routeId?: string | null; tripId?: string | null } = {},
  ): TripUpdatesFeedV2 {
    const { staticVersion, tripIndex } = currentStatic(deps);
    return buildTripUpdatesFeed(deps.rawTripUpdates(), {
      feedTimeMs: deps.lastTripUpdatesFetchTime(),
      serverTime: deps.now(),
      staticVersion,
      tripIndex,
      routeId: filter.routeId ?? null,
      tripId: filter.tripId ?? null,
    });
  }

  function stopEtas(stopId: string): EtaResponseV2 {
    const { staticVersion, tripIndex } = currentStatic(deps);
    const feed = tripUpdates();
    const index = buildStopServingIndex(feed.tripUpdates, deps.servedStopIdsByTrip() ?? undefined);
    return buildStopEtas(snapshot().vehicles, index, {
      stopId,
      nowSeconds: Math.floor(deps.now() / 1000),
      feedTimeMs: deps.lastVehicleFetchTime(),
      serverTime: deps.now(),
      staticVersion,
      tripIndex,
    });
  }

  return { snapshot, tripUpdates, stopEtas };
}
