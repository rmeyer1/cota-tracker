/** Domain types decoded from the COTA GTFS-RT feeds. */

import type { DirectionId, VehicleStatusV2 } from "../shared/contract";

/** Legacy v1 shape returned by /api/vehicles, /api/trip-updates and Redis. */
export interface VehiclePosition {
  vehicleId: string;
  tripId: string;
  routeId: string;
  latitude: number;
  longitude: number;
  bearing: number;
  speed: number;
  timestamp: number;
  label: string;
  currentStopSequence: number;
  stopId: string;
  currentStatus: string;
}

/** Honest decode of a GTFS-RT VehiclePosition: absent fields are null, not defaults. */
export interface RawVehiclePosition {
  vehicleId: string;
  tripId: string | null;
  routeId: string | null;
  directionId: DirectionId;
  latitude: number;
  longitude: number;
  bearing: number | null;
  speed: number | null;
  timestamp: number;
  label: string;
  currentStopSequence: number | null;
  stopId: string | null;
  currentStatus: VehicleStatusV2 | null;
}

/** Legacy v1 shape returned by /api/trip-updates and Redis. */
export interface TripUpdate {
  tripId: string;
  routeId: string;
  stopTimeUpdates: StopTimeUpdate[];
}

export interface StopTimeUpdate {
  stopId: string;
  stopSequence: number;
  arrivalDelay: number;
  departureDelay: number;
}

/** Honest TripUpdate decode retaining predicted arrival/departure times. */
export interface RawTripUpdate {
  tripId: string | null;
  routeId: string | null;
  stopTimeUpdates: RawStopTimeUpdate[];
}

export interface RawStopTimeUpdate {
  stopId: string | null;
  stopSequence: number | null;
  arrivalDelay: number | null;
  departureDelay: number | null;
  arrivalTime: number | null;
  departureTime: number | null;
  /** 0 = SCHEDULED, 1 = SKIPPED, 2 = NO_DATA; null when absent from the feed. */
  scheduleRelationship: number | null;
}

export interface ServiceAlert {
  id: string;
  headerText: string;
  descriptionText: string;
  cause: string;
  effect: string;
  routeIds: string[];
  stopIds: string[];
  activePeriods: { start: number; end: number }[];
}
