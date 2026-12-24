import type {
  RawStopTimeUpdate,
  RawTripUpdate,
  RawVehiclePosition,
  StopTimeUpdate,
  TripUpdate,
  VehiclePosition,
} from "./gtfs-realtime-types";

// Legacy v1 defaults predate honest nulls: absent feed fields were rendered as
// zero, empty strings and IN_TRANSIT_TO. These adapters keep /api/vehicles,
// /api/trip-updates and WebSocket payloads byte-shape compatible with v1.

export function toLegacyVehicle(raw: RawVehiclePosition): VehiclePosition {
  return {
    vehicleId: raw.vehicleId,
    tripId: raw.tripId ?? "",
    routeId: raw.routeId ?? "",
    latitude: raw.latitude,
    longitude: raw.longitude,
    bearing: raw.bearing ?? 0,
    speed: raw.speed ?? 0,
    timestamp: raw.timestamp,
    label: raw.label,
    currentStopSequence: raw.currentStopSequence ?? 0,
    stopId: raw.stopId ?? "",
    currentStatus: raw.currentStatus ?? "IN_TRANSIT_TO",
  };
}

export function toLegacyVehicles(raw: RawVehiclePosition[]): VehiclePosition[] {
  return raw.map(toLegacyVehicle);
}

function toLegacyStopTimeUpdate(raw: RawStopTimeUpdate): StopTimeUpdate {
  return {
    stopId: raw.stopId ?? "",
    stopSequence: raw.stopSequence ?? 0,
    arrivalDelay: raw.arrivalDelay ?? 0,
    departureDelay: raw.departureDelay ?? 0,
  };
}

export function toLegacyTripUpdate(raw: RawTripUpdate): TripUpdate {
  return {
    tripId: raw.tripId ?? "",
    routeId: raw.routeId ?? "",
    stopTimeUpdates: raw.stopTimeUpdates.map(toLegacyStopTimeUpdate),
  };
}

export function toLegacyTripUpdates(raw: RawTripUpdate[]): TripUpdate[] {
  return raw.map(toLegacyTripUpdate);
}
