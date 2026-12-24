import type { VehiclesSnapshotV2 } from "@shared/contract";

export type VehicleSourceKind = "live" | "fixture";
export type SnapshotListener = (snapshot: VehiclesSnapshotV2) => void;
export type ConnectionListener = (connected: boolean) => void;

export interface VehicleSource {
  readonly kind: VehicleSourceKind;
  subscribe(listener: SnapshotListener): () => void;
  subscribeConnection(listener: ConnectionListener): () => void;
}
