/** Domain types decoded from the COTA GTFS-RT feeds. */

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
