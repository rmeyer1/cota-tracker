import type { VehicleSnapshot } from "./websocket";
import { getCachedVehicles, getLastFetchTime } from "./cache/liveState";

export {
  getCachedAlerts,
  getCachedTripUpdates,
  getCachedVehicles,
  getLastFetchTime,
  getLastTripUpdatesFetchTime,
  getRawTripUpdates,
  getRawVehicles,
} from "./cache/liveState";
export { fetchVehiclePositions } from "./ingest/vehicleFeed";
export { fetchTripUpdates } from "./ingest/tripFeed";
export { fetchServiceAlerts } from "./ingest/alertFeed";
export { startPolling, stopPolling } from "./ingest/polling";
export type {
  ServiceAlert,
  StopTimeUpdate,
  TripUpdate,
  VehiclePosition,
} from "./gtfs-realtime-types";

/** Snapshot for v1 WS push-on-connect; null until the first vehicle feed arrives. */
export function getVehicleSnapshot(): VehicleSnapshot | null {
  const timestamp = getLastFetchTime();
  if (timestamp <= 0) return null;
  return { vehicles: getCachedVehicles(), timestamp };
}
