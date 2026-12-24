import {
  getRedisClient,
  getRedisPublisher,
  REDIS_UPDATES_CHANNEL,
} from "./redisClient";
import { getCachedAlerts, getCachedTripUpdates, getCachedVehicles } from "./liveState";
import type { ServiceAlert, TripUpdate, VehiclePosition } from "../gtfs-realtime-types";

// Cache keys
const CACHE_KEYS = {
  VEHICLES: "cota:vehicles",
  TRIP_UPDATES: "cota:trip_updates",
  ALERTS: "cota:alerts",
  TRAFFIC: "cota:traffic",
  WEATHER: "cota:weather",
  LAST_UPDATE: "cota:last_update",
} as const;

// TTL in seconds (refresh before expiry to ensure freshness)
const CACHE_TTL = 30;

function report(operation: string, err: unknown): void {
  console.error(`[Redis] Error ${operation}:`, err);
}

export async function cacheVehicles(
  vehicles: VehiclePosition[],
  feedTime?: number,
): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    const pipeline = client.pipeline();
    pipeline.set(CACHE_KEYS.VEHICLES, JSON.stringify(vehicles), "EX", CACHE_TTL);
    const lastUpdate = feedTime && feedTime > 0 ? feedTime * 1000 : Date.now();
    pipeline.set(CACHE_KEYS.LAST_UPDATE, lastUpdate.toString(), "EX", CACHE_TTL);
    await pipeline.exec();
  } catch (err) {
    report("caching vehicles", err);
  }
}

export async function cacheTripUpdates(updates: TripUpdate[]): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(CACHE_KEYS.TRIP_UPDATES, JSON.stringify(updates), "EX", CACHE_TTL);
  } catch (err) {
    report("caching trip updates", err);
  }
}

export async function cacheAlerts(alerts: ServiceAlert[]): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(CACHE_KEYS.ALERTS, JSON.stringify(alerts), "EX", CACHE_TTL);
  } catch (err) {
    report("caching alerts", err);
  }
}

async function writeJson(key: string, data: unknown, label: string): Promise<void> {
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(key, JSON.stringify(data), "EX", CACHE_TTL);
  } catch (err) {
    report(label, err);
  }
}

export function cacheTraffic(data: unknown): Promise<void> {
  return writeJson(CACHE_KEYS.TRAFFIC, data, "caching traffic");
}

export function cacheWeather(data: unknown): Promise<void> {
  return writeJson(CACHE_KEYS.WEATHER, data, "caching weather");
}

async function readJson<T>(key: string, label: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;
  try {
    const cached = await client.get(key);
    return cached ? (JSON.parse(cached) as T) : null;
  } catch (err) {
    report(label, err);
    return null;
  }
}

export async function getCachedVehiclesFromRedis(): Promise<VehiclePosition[]> {
  const cached = await readJson<VehiclePosition[]>(CACHE_KEYS.VEHICLES, "getting cached vehicles");
  return cached ?? getCachedVehicles();
}

export async function getCachedTripUpdatesFromRedis(): Promise<TripUpdate[]> {
  const cached = await readJson<TripUpdate[]>(
    CACHE_KEYS.TRIP_UPDATES,
    "getting cached trip updates",
  );
  return cached ?? getCachedTripUpdates();
}

export async function getCachedAlertsFromRedis(): Promise<ServiceAlert[]> {
  const cached = await readJson<ServiceAlert[]>(CACHE_KEYS.ALERTS, "getting cached alerts");
  return cached ?? getCachedAlerts();
}

export async function getLastUpdateFromRedis(): Promise<number> {
  const client = getRedisClient();
  if (!client) return 0;
  try {
    const cached = await client.get(CACHE_KEYS.LAST_UPDATE);
    return cached ? parseInt(cached, 10) : 0;
  } catch (err) {
    report("getting last update time", err);
    return 0;
  }
}

export async function publishVehicleUpdate(timestamp: number = Date.now()): Promise<void> {
  const publisher = getRedisPublisher();
  if (!publisher) return;
  try {
    const data = {
      vehicles: getCachedVehicles(),
      tripUpdates: getCachedTripUpdates(),
      alerts: getCachedAlerts(),
      timestamp,
    };
    await publisher.publish(REDIS_UPDATES_CHANNEL, JSON.stringify(data));
  } catch (err) {
    report("publishing vehicle update", err);
  }
}
