import type { VehiclesSnapshotV2 } from "@shared/contract";
import type { FreshnessState } from "./freshness";

export type VehicleSourceKind = "live" | "fixture";
export type SnapshotListener = (snapshot: VehiclesSnapshotV2) => void;
export type ConnectionListener = (connected: boolean) => void;
export type FreshnessListener = (state: FreshnessState) => void;

export interface VehicleSource {
  readonly kind: VehicleSourceKind;
  subscribe(listener: SnapshotListener): () => void;
  subscribeConnection(listener: ConnectionListener): () => void;
  subscribeFreshness?(listener: FreshnessListener): () => void;
}
