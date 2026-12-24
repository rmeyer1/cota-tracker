import type { ShapeBundleV2, StopBundleV2, TripBundleV2 } from "../../shared/contract";
import type { StaticFeedDates } from "./rows";
import type { RoutesCatalog } from "./routes";
import type { StopsIndex } from "./stops";

export interface StaticBundleSet {
  staticVersion: string;
  shapes: ShapeBundleV2;
  trips: TripBundleV2;
  routesCatalog: RoutesCatalog;
  stopsIndex: StopsIndex;
  stops?: StopBundleV2;
  /** Optional tripId -> served stopIds map from stop_times.txt. */
  servedStopIdsByTrip?: Record<string, string[]>;
  feedDates?: StaticFeedDates;
}

export interface StaticBundleStore {
  current(): StaticBundleSet | null;
  byVersion(version: string): StaticBundleSet | null;
  versions(): string[];
  set(bundle: StaticBundleSet): void;
}

/** Holds the current and prior static bundles in memory, keyed by staticVersion. */
export function createStaticBundleStore(): StaticBundleStore {
  const versions = new Map<string, StaticBundleSet>();
  let currentVersion: string | null = null;

  return {
    current() {
      return currentVersion ? versions.get(currentVersion) ?? null : null;
    },
    byVersion(version: string) {
      return versions.get(version) ?? null;
    },
    versions() {
      return [...versions.keys()];
    },
    set(bundle: StaticBundleSet) {
      versions.set(bundle.staticVersion, bundle);
      currentVersion = bundle.staticVersion;
    },
  };
}

export const staticBundles = createStaticBundleStore();
