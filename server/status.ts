import type { Express } from "express";
import { storage, pool } from "./storage";
import {
  getCachedAlerts,
  getCachedVehicles,
  getLastFetchTime,
  getLastTripUpdatesFetchTime,
} from "./cache/liveState";
import { getCachedWeather } from "./weather";
import { getCachedTraffic } from "./traffic";
import { getRedisProbe } from "./redis-cache";
import { getClientCount, isWebSocketAvailable } from "./websocket";
import { getV2ClientCount, isV2WebSocketAvailable } from "./v2/ws";
import { dbHealthCheck, redisHealthCheck, type DbHealth, type RedisHealth } from "./health";
import { describeFeed, describeWs, type FeedDiagnostics, type WsDiagnostics } from "./status-diagnostics";
import { currentStaticStatus, type StaticStatusDiagnostics } from "./static/diagnostics";

export interface StatusDeps {
  dbHealth: () => Promise<DbHealth>;
  redisHealth: () => Promise<RedisHealth>;
  hasData: () => Promise<boolean>;
  now?: () => number;
  feedTimeMs?: () => number;
  tripFeedTimeMs?: () => number;
  ws?: () => WsDiagnostics;
  staticStatus?: () => StaticStatusDiagnostics;
}

export interface FeedSummary {
  feedTime: number | null;
  feedAgeMs: number | null;
  feedAgeSeconds: number | null;
  staleAfterMs: number;
  fresh: boolean | null;
}

function defaultDeps(): StatusDeps {
  return {
    dbHealth: () => dbHealthCheck(pool),
    redisHealth: () => redisHealthCheck(getRedisProbe()),
    hasData: () => storage.hasData(),
    now: () => Date.now(),
    feedTimeMs: () => getLastFetchTime(),
    tripFeedTimeMs: () => getLastTripUpdatesFetchTime(),
    ws: () =>
      describeWs(
        { available: isWebSocketAvailable(), clientCount: getClientCount() },
        { available: isV2WebSocketAvailable(), clientCount: getV2ClientCount() },
      ),
  };
}

function defaultWs(): WsDiagnostics {
  return describeWs(
    { available: isWebSocketAvailable(), clientCount: getClientCount() },
    { available: isV2WebSocketAvailable(), clientCount: getV2ClientCount() },
  );
}

function buildDiagnostics(deps: StatusDeps, nowMs: number) {
  const feedTimeMs = deps.feedTimeMs?.() ?? getLastFetchTime();
  const tripFeedTimeMs = deps.tripFeedTimeMs?.() ?? getLastTripUpdatesFetchTime();
  return {
    feedTimeMs,
    feed: describeFeed(feedTimeMs, nowMs),
    tripFeed: describeFeed(tripFeedTimeMs, nowMs),
    ws: deps.ws?.() ?? defaultWs(),
  };
}

async function buildStatus(deps: StatusDeps) {
  const [db, redis] = await Promise.all([deps.dbHealth(), deps.redisHealth()]);
  const hasData = db.ok ? await deps.hasData().catch(() => false) : false;
  const nowMs = (deps.now ?? Date.now)();
  const { feedTimeMs, feed, tripFeed, ws } = buildDiagnostics(deps, nowMs);
  const weather = getCachedWeather();
  const traffic = getCachedTraffic();
  return {
    ...buildFeedFields(hasData, feedTimeMs, feed, tripFeed),
    ...buildAuxiliaryFields(weather, traffic),
    static: (deps.staticStatus ?? (() => currentStaticStatus(nowMs)))(),
    uptime: process.uptime(),
    status: db.ok ? "ok" : "degraded",
    db,
    redis,
    latency: {
      db: db.ok ? db.latencyMs ?? null : null,
      redis: redis.ok ? redis.latency ?? null : null,
    },
    ws,
  };
}

function buildFeedFields(
  hasData: boolean,
  feedTimeMs: number,
  feed: FeedDiagnostics,
  tripFeed: FeedDiagnostics,
) {
  return {
    gtfsLoaded: hasData,
    vehicleCount: getCachedVehicles().length,
    alertCount: getCachedAlerts().length,
    lastRealtimeUpdate: feedTimeMs,
    feedTime: feed.feedTime,
    feedAgeMs: feed.feedAgeMs,
    feedAgeSeconds: feed.feedAgeSeconds,
    feedFresh: feed.fresh,
    feeds: { vehicles: feed, tripUpdates: tripFeed },
  };
}

function buildAuxiliaryFields(
  weather: ReturnType<typeof getCachedWeather>,
  traffic: ReturnType<typeof getCachedTraffic>,
) {
  return {
    weatherEnabled: !!weather.current,
    trafficEnabled: traffic.enabled,
    trafficIncidentCount: traffic.incidents.length,
  };
}

export function registerStatusRoute(app: Express, deps: StatusDeps = defaultDeps()): void {
  app.get("/api/status", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const body = await buildStatus(deps);
    if (body.db.ok) return res.json(body);
    res.setHeader("Retry-After", "5");
    return res.status(503).json(body);
  });
}
