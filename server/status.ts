import type { Express } from "express";
import { storage, pool } from "./storage";
import { getCachedVehicles, getCachedAlerts, getLastFetchTime } from "./cache/liveState";
import { getCachedWeather } from "./weather";
import { getCachedTraffic } from "./traffic";
import { getRedisProbe } from "./redis-cache";
import { getClientCount, isWebSocketAvailable } from "./websocket";
import { dbHealthCheck, redisHealthCheck, type DbHealth, type RedisHealth } from "./health";

export interface StatusDeps {
  dbHealth: () => Promise<DbHealth>;
  redisHealth: () => Promise<RedisHealth>;
  hasData: () => Promise<boolean>;
}

function defaultDeps(): StatusDeps {
  return {
    dbHealth: () => dbHealthCheck(pool),
    redisHealth: () => redisHealthCheck(getRedisProbe()),
    hasData: () => storage.hasData(),
  };
}

async function buildStatus(deps: StatusDeps) {
  const [db, redis] = await Promise.all([deps.dbHealth(), deps.redisHealth()]);
  const hasData = db.ok ? await deps.hasData().catch(() => false) : false;
  const weather = getCachedWeather();
  const traffic = getCachedTraffic();
  return {
    gtfsLoaded: hasData,
    vehicleCount: getCachedVehicles().length,
    alertCount: getCachedAlerts().length,
    weatherEnabled: !!weather.current,
    trafficEnabled: traffic.enabled,
    trafficIncidentCount: traffic.incidents.length,
    lastRealtimeUpdate: getLastFetchTime(),
    uptime: process.uptime(),
    status: db.ok ? "ok" : "degraded",
    db,
    redis,
    ws: {
      available: isWebSocketAvailable(),
      clientCount: getClientCount(),
    },
  };
}

export function registerStatusRoute(app: Express, deps: StatusDeps = defaultDeps()): void {
  app.get("/api/status", async (_req, res) => {
    const body = await buildStatus(deps);
    if (body.db.ok) return res.json(body);
    res.setHeader("Retry-After", "5");
    return res.status(503).json(body);
  });
}
