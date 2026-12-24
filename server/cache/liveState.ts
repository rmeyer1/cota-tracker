import type {
  RawTripUpdate,
  RawVehiclePosition,
  ServiceAlert,
  TripUpdate,
  VehiclePosition,
} from "../gtfs-realtime-types";

/**
 * In-memory snapshot of the latest accepted GTFS-RT feeds. Ingest writes here;
 * delivery and v2 sources read through these accessors so neither layer needs
 * to import feed fetch/decode code directly.
 */
let rawVehicles: RawVehiclePosition[] = [];
let cachedVehicles: VehiclePosition[] = [];
let rawTripUpdates: RawTripUpdate[] = [];
let cachedTripUpdates: TripUpdate[] = [];
let cachedAlerts: ServiceAlert[] = [];
let lastFetchTime = 0;
let lastTripUpdatesFetchTime = 0;

export function getCachedVehicles(): VehiclePosition[] {
  return cachedVehicles;
}

export function getRawVehicles(): RawVehiclePosition[] {
  return rawVehicles;
}

export function getCachedTripUpdates(): TripUpdate[] {
  return cachedTripUpdates;
}

export function getRawTripUpdates(): RawTripUpdate[] {
  return rawTripUpdates;
}

export function getCachedAlerts(): ServiceAlert[] {
  return cachedAlerts;
}

export function getLastFetchTime(): number {
  return lastFetchTime;
}

export function getLastTripUpdatesFetchTime(): number {
  return lastTripUpdatesFetchTime;
}

export function acceptVehicleFeed(
  raw: RawVehiclePosition[],
  legacy: VehiclePosition[],
  feedTimeMs: number,
): void {
  rawVehicles = raw;
  cachedVehicles = legacy;
  lastFetchTime = feedTimeMs;
}

export function acceptTripUpdatesFeed(
  raw: RawTripUpdate[],
  legacy: TripUpdate[],
  feedTimeMs: number,
): void {
  rawTripUpdates = raw;
  cachedTripUpdates = legacy;
  lastTripUpdatesFetchTime = feedTimeMs;
}

export function acceptAlertsFeed(alerts: ServiceAlert[]): void {
  cachedAlerts = alerts;
}

export function resetLiveState(): void {
  rawVehicles = [];
  cachedVehicles = [];
  rawTripUpdates = [];
  cachedTripUpdates = [];
  cachedAlerts = [];
  lastFetchTime = 0;
  lastTripUpdatesFetchTime = 0;
}
