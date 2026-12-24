import { useEffect, useState } from "react";
import {
  createDedupeFilter,
  toLegacyVehicles,
  type FreshnessState,
  type Vehicle,
  type VehicleSource,
} from "@/transport";

export interface SnapshotState {
  vehicles: Vehicle[];
  updatedAt: number | undefined;
  /** Upstream feed time in ms (0 when unknown); never client receipt time. */
  feedTimeMs: number | undefined;
  /** Static GTFS version advertised by the latest snapshot. */
  staticVersion: string | undefined;
  /** live | stale | offline derived from upstream feed time. */
  freshness: FreshnessState | undefined;
  connected: boolean;
  hasSnapshot: boolean;
}

function laterFeedTime(previous: number | undefined, feedTime: number): number {
  const next = feedTime > 0 ? feedTime * 1000 : 0;
  if (previous === undefined) return next;
  return next > previous ? next : previous;
}

export function useVehicleSnapshots(source: VehicleSource): SnapshotState {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [updatedAt, setUpdatedAt] = useState<number | undefined>(undefined);
  const [feedTimeMs, setFeedTimeMs] = useState<number | undefined>(undefined);
  const [staticVersion, setStaticVersion] = useState<string | undefined>(undefined);
  const [freshness, setFreshness] = useState<FreshnessState | undefined>(undefined);
  const [connected, setConnected] = useState(false);
  const [hasSnapshot, setHasSnapshot] = useState(false);

  useEffect(() => {
    const dedupe = createDedupeFilter();
    const unsubscribe = source.subscribe((snapshot) => {
      setFeedTimeMs((previous) => laterFeedTime(previous, snapshot.feedTime));
      setStaticVersion(snapshot.staticVersion);
      const accepted = dedupe.accept(snapshot);
      if (!accepted) return;
      setVehicles(toLegacyVehicles(accepted));
      setUpdatedAt(accepted.serverTime);
      setHasSnapshot(true);
    });
    const unsubscribeConnection = source.subscribeConnection(setConnected);
    const unsubscribeFreshness = source.subscribeFreshness?.(setFreshness);
    return () => {
      unsubscribe();
      unsubscribeConnection();
      unsubscribeFreshness?.();
    };
  }, [source]);

  return { vehicles, updatedAt, feedTimeMs, staticVersion, freshness, connected, hasSnapshot };
}
