import { useEffect, useRef, useState } from "react";
import type { VehiclesSnapshotV2 } from "@shared/contract";
import {
  createDedupeFilter,
  toLegacyVehicles,
  type FreshnessState,
  type Vehicle,
  type VehicleSource,
} from "@/transport";

export interface SnapshotState {
  vehicles: Vehicle[];
  /** Latest accepted raw snapshot for the motion engine (full vehicle list). */
  snapshot: VehiclesSnapshotV2 | null;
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
  const [snapshot, setSnapshot] = useState<VehiclesSnapshotV2 | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | undefined>(undefined);
  const [feedTimeMs, setFeedTimeMs] = useState<number | undefined>(undefined);
  const [staticVersion, setStaticVersion] = useState<string | undefined>(undefined);
  const [freshness, setFreshness] = useState<FreshnessState | undefined>(undefined);
  const [connected, setConnected] = useState(false);
  const [hasSnapshot, setHasSnapshot] = useState(false);

  useEffect(() => {
    const dedupe = createDedupeFilter();
    let engineFeedTime = -1;
    const unsubscribe = source.subscribe((incoming) => {
      setFeedTimeMs((previous) => laterFeedTime(previous, incoming.feedTime));
      setStaticVersion(incoming.staticVersion);
      if (incoming.feedTime > engineFeedTime) {
        engineFeedTime = incoming.feedTime;
        setSnapshot(incoming);
      }
      const accepted = dedupe.accept(incoming);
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

  return {
    vehicles,
    snapshot,
    updatedAt,
    feedTimeMs,
    staticVersion,
    freshness,
    connected,
    hasSnapshot,
  };
}
