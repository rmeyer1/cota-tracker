import {
  cacheVehicles,
  cacheTripUpdates,
  cacheAlerts,
  publishVehicleUpdate,
  isRedisAvailable,
} from "./redis-cache";
import { broadcastVehicleUpdate, type VehicleSnapshot } from "./websocket";
import { createFeedCache, readFeedTime } from "./cache/feedCache";
import { createFeedPoller } from "./cache/feedPoller";
import {
  decodeAlertFeed,
  decodeTripFeed,
  decodeVehicleFeed,
} from "./gtfs-realtime-decoders";
import { emitVehicleFeedUpdate } from "./feed-events";
import { toLegacyVehicles, toLegacyTripUpdates } from "./v1-adapter";
import type {
  RawTripUpdate,
  RawVehiclePosition,
  ServiceAlert,
  TripUpdate,
  VehiclePosition,
} from "./gtfs-realtime-types";

export type {
  ServiceAlert,
  StopTimeUpdate,
  TripUpdate,
  VehiclePosition,
} from "./gtfs-realtime-types";

const VEHICLE_POSITIONS_URL = "https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/Vehicle/VehiclePositions.pb";
const TRIP_UPDATES_URL = "https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/TripUpdate/TripUpdates.pb";
const ALERTS_URL = "https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/Alert/Alerts.pb";

// Raw honest decode feeds v2; legacy v1 shapes stay cached for v1 endpoints.
let rawVehicles: RawVehiclePosition[] = [];
let cachedVehicles: VehiclePosition[] = [];
let rawTripUpdates: RawTripUpdate[] = [];
let cachedTripUpdates: TripUpdate[] = [];
let cachedAlerts: ServiceAlert[] = [];
let lastFetchTime = 0;
let lastTripUpdatesFetchTime = 0;

const vehicleFeedCache = createFeedCache<RawVehiclePosition>();

const vehiclePoller = createFeedPoller<RawVehiclePosition>({
  url: VEHICLE_POSITIONS_URL,
  cache: vehicleFeedCache,
  decode: decodeVehicleFeed,
  log: (message) => console.warn(message),
  onUpdate: async (update) => {
    rawVehicles = update.items;
    cachedVehicles = toLegacyVehicles(update.items);
    lastFetchTime = update.feedTime > 0 ? update.feedTime * 1000 : Date.now();
    console.log(`[GTFS-RT] Fetched ${update.items.length} vehicle positions`);
    broadcastVehicleUpdate(cachedVehicles, lastFetchTime);
    emitVehicleFeedUpdate(lastFetchTime);
    await cacheVehicles(cachedVehicles, update.feedTime);
    if (isRedisAvailable()) await publishVehicleUpdate(lastFetchTime);
  },
});

export async function fetchVehiclePositions(): Promise<VehiclePosition[]> {
  const result = await vehiclePoller.poll();
  if (result.status === "failed") {
    console.error(`[GTFS-RT] Vehicle positions fetch failed: ${result.reason}`);
  }
  return cachedVehicles;
}

export async function fetchTripUpdates(): Promise<TripUpdate[]> {
  try {
    const response = await fetch(TRIP_UPDATES_URL);
    if (!response.ok) {
      console.error(`[GTFS-RT] Trip updates fetch failed: ${response.status}`);
      return cachedTripUpdates;
    }

    const decoded = decodeTripFeed(Buffer.from(await response.arrayBuffer()));
    rawTripUpdates = decoded.items;
    cachedTripUpdates = toLegacyTripUpdates(decoded.items);
    const headerSeconds = readFeedTime(decoded.header as { timestamp?: unknown });
    lastTripUpdatesFetchTime = headerSeconds > 0 ? headerSeconds * 1000 : 0;
    console.log(`[GTFS-RT] Fetched ${cachedTripUpdates.length} trip updates`);

    await cacheTripUpdates(cachedTripUpdates);

    return cachedTripUpdates;
  } catch (err) {
    console.error("[GTFS-RT] Error fetching trip updates:", err);
    return cachedTripUpdates;
  }
}

export function getCachedVehicles(): VehiclePosition[] {
  return cachedVehicles;
}

export function getCachedTripUpdates(): TripUpdate[] {
  return cachedTripUpdates;
}

export function getRawVehicles(): RawVehiclePosition[] {
  return rawVehicles;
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

/** Snapshot for v1 WS push-on-connect; null until the first vehicle feed arrives. */
export function getVehicleSnapshot(): VehicleSnapshot | null {
  const current = vehicleFeedCache.current();
  if (!current || lastFetchTime <= 0) return null;
  return { vehicles: cachedVehicles, timestamp: lastFetchTime };
}

export async function fetchServiceAlerts(): Promise<ServiceAlert[]> {
  try {
    const response = await fetch(ALERTS_URL);
    if (!response.ok) {
      console.error(`[GTFS-RT] Alerts fetch failed: ${response.status}`);
      return cachedAlerts;
    }

    const decoded = decodeAlertFeed(Buffer.from(await response.arrayBuffer()));
    cachedAlerts = decoded.items;
    console.log(`[GTFS-RT] Fetched ${cachedAlerts.length} service alerts`);

    await cacheAlerts(cachedAlerts);

    return cachedAlerts;
  } catch (err) {
    console.error("[GTFS-RT] Error fetching service alerts:", err);
    return cachedAlerts;
  }
}

// Start polling
let pollInterval: NodeJS.Timeout | null = null;

export function startPolling(intervalMs = 15000): void {
  console.log(`[GTFS-RT] Starting real-time polling every ${intervalMs / 1000}s`);

  fetchVehiclePositions();
  fetchTripUpdates();
  fetchServiceAlerts();

  pollInterval = setInterval(async () => {
    await fetchVehiclePositions();
    await fetchTripUpdates();
    await fetchServiceAlerts();
  }, intervalMs);
}

export function stopPolling(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}
