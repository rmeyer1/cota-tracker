import type { VehiclesSnapshotV2 } from "@shared/contract";

export interface Vehicle {
  vehicleId: string;
  tripId: string;
  routeId: string;
  latitude: number;
  longitude: number;
  bearing: number;
  speed: number;
  timestamp: number;
  label: string;
  currentStatus: string;
}

export function toLegacyVehicles(snapshot: VehiclesSnapshotV2): Vehicle[] {
  return snapshot.vehicles.map((fix) => ({
    vehicleId: fix.id,
    tripId: fix.tripId ?? "",
    routeId: fix.routeId,
    latitude: fix.lat,
    longitude: fix.lon,
    bearing: fix.bearing ?? 0,
    speed: fix.speed ?? 0,
    timestamp: fix.timestamp,
    label: "",
    currentStatus: fix.status ?? "",
  }));
}
