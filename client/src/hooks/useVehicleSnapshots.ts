import { useEffect, useState } from "react";
import { toLegacyVehicles, type Vehicle, type VehicleSource } from "@/transport";

export interface SnapshotState {
  vehicles: Vehicle[];
  updatedAt: number | undefined;
  connected: boolean;
  hasSnapshot: boolean;
}

export function useVehicleSnapshots(source: VehicleSource): SnapshotState {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [updatedAt, setUpdatedAt] = useState<number | undefined>(undefined);
  const [connected, setConnected] = useState(false);
  const [hasSnapshot, setHasSnapshot] = useState(false);

  useEffect(() => {
    const unsubscribe = source.subscribe((snapshot) => {
      setVehicles(toLegacyVehicles(snapshot));
      setUpdatedAt(snapshot.serverTime);
      setHasSnapshot(true);
    });
    const unsubscribeConnection = source.subscribeConnection(setConnected);
    return () => {
      unsubscribe();
      unsubscribeConnection();
    };
  }, [source]);

  return { vehicles, updatedAt, connected, hasSnapshot };
}
