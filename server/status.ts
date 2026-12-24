import type { Express } from "express";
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
import { redisHealthCheck, type RedisHealth } from "./health";
import { describeFeed, describeWs, type FeedDiagnostics, type WsDiagnostics } from "./status-diagnostics";
import { currentStaticStatus, type StaticStatusDiagnostics } from "./static/diagnostics";

export interface StatusDeps {
  redisHealth: () => Promise<RedisHealth>;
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
    redisHealth: () => redisHealthCheck(getRedisProbe()),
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

/** Healthy when the static bundle is loaded and both live feeds are fresh. */
function isHealthy(
  staticLoaded: boolean,
  feed: FeedDiagnostics,
  tripFeed: FeedDiagnostics,
): boolean {
  return staticLoaded && feed.fresh === true && tripFeed.fresh === true;
}

async function buildStatus(deps: StatusDeps) {
  const redis = await deps.redisHealth();
  const nowMs = (deps.now ?? Date.now)();
  const { feedTimeMs, feed, tripFeed, ws } = buildDiagnostics(deps, nowMs);
  const weather = getCachedWeather();
  const traffic = getCachedTraffic();
  const staticDiagnostics = (deps.staticStatus ?? (() => currentStaticStatus(nowMs)))();
  return {
    ...buildFeedFields(staticDiagnostics.loaded, feedTimeMs, feed, tripFeed),
    ...buildAuxiliaryFields(weather, traffic),
    static: staticDiagnostics,
    uptime: process.uptime(),
    status: isHealthy(staticDiagnostics.loaded, feed, tripFeed) ? "ok" : "degraded",
    redis,
    latency: {
      redis: redis.ok ? redis.latency ?? null : null,
    },
    ws,
  };
}

function buildFeedFields(
  staticLoaded: boolean,
  feedTimeMs: number,
  feed: FeedDiagnostics,
  tripFeed: FeedDiagnostics,
) {
  return {
    gtfsLoaded: staticLoaded,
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
    if (body.status === "ok") return res.json(body);
    res.setHeader("Retry-After", "5");
    return res.status(503).json(body);
  });
}
