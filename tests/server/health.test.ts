import { describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { redisHealthCheck, type RedisProbe } from "../../server/health";
import { registerStatusRoute } from "../../server/status";

function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

describe("redisHealthCheck", () => {
  it("reports unconfigured Redis without pinging", async () => {
    const result = await redisHealthCheck({ configured: false, client: null });
    expect(result).toEqual({ ok: false, configured: false, error: "REDIS_URL not configured" });
  });

  it("reports configured-but-disconnected Redis", async () => {
    const result = await redisHealthCheck({ configured: true, client: null });
    expect(result).toEqual({ ok: false, configured: true, error: "Redis not connected" });
  });

  it("pings a connected client and reports latency", async () => {
    const result = await redisHealthCheck({
      configured: true,
      client: { ping: async () => "PONG" },
    });
    expect(result.ok).toBe(true);
    expect(result.configured).toBe(true);
    expect(typeof result.latency).toBe("number");
  });

  it("times out a hung Redis ping", async () => {
    const probe: RedisProbe = { configured: true, client: { ping: () => new Promise(() => {}) } };
    const result = await redisHealthCheck(probe, 30);
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Redis ping timeout");
  });
});

function staticLoaded(loaded: boolean) {
  return {
    loaded,
    staticVersion: loaded ? "2026-SEP-07-BB_20260924" : null,
    tripCount: loaded ? 5976 : 0,
    shapeCount: loaded ? 141 : 0,
    routeCount: loaded ? 43 : 0,
    routesCatalogCount: loaded ? 43 : 0,
    stopCount: loaded ? 2977 : 0,
    feedStartDate: null,
    feedEndDate: null,
    feedExpired: false,
    shapeResolution: {
      staticVersion: null,
      trips: 0,
      shapes: 0,
      routes: 0,
      vehicles: 0,
      withTripId: 0,
      tripMatched: 0,
      shapeResolved: 0,
      resolutionRate: null,
      unresolvedTripIds: [],
    },
    parity: {
      ok: loaded,
      catalogRoutes: loaded ? 43 : 0,
      tripRoutes: 0,
      vehicleRoutes: 0,
      missingFromCatalog: [],
    },
  };
}

const FRESH_FEED_MS = 1_700_000_000_000;

describe("/api/status without Postgres", () => {
  it("returns 200 and ok when the bundle and feeds are healthy, with no db block", async () => {
    const app = express();
    registerStatusRoute(app, {
      redisHealth: async () => ({ ok: false, configured: false, error: "REDIS_URL not configured" }),
      now: () => FRESH_FEED_MS + 5_000,
      feedTimeMs: () => FRESH_FEED_MS,
      tripFeedTimeMs: () => FRESH_FEED_MS,
      staticStatus: () => staticLoaded(true),
    });
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.status).toBe("ok");
    expect(body.db).toBeUndefined();
    expect(body.gtfsLoaded).toBe(true);
    expect(body.feeds.vehicles.fresh).toBe(true);
    expect(body.redis).toEqual({ ok: false, configured: false, error: "REDIS_URL not configured" });
    expect(body.latency).toEqual({ redis: null });
    server.close();
  });

  it("keeps /api/status green even when Redis is down", async () => {
    const app = express();
    registerStatusRoute(app, {
      redisHealth: async () => ({ ok: false, configured: true, error: "Redis ping timeout" }),
      now: () => FRESH_FEED_MS + 5_000,
      feedTimeMs: () => FRESH_FEED_MS,
      tripFeedTimeMs: () => FRESH_FEED_MS,
      staticStatus: () => staticLoaded(true),
    });
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.redis.ok).toBe(false);
    server.close();
  });

  it("reports degraded when the bundle is not loaded or feeds are stale", async () => {
    const app = express();
    registerStatusRoute(app, {
      redisHealth: async () => ({ ok: true, configured: true, latency: 1 }),
      now: () => FRESH_FEED_MS + 200_000,
      feedTimeMs: () => FRESH_FEED_MS,
      tripFeedTimeMs: () => FRESH_FEED_MS,
      staticStatus: () => staticLoaded(false),
    });
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(body.status).toBe("degraded");
    expect(body.gtfsLoaded).toBe(false);
    expect(body.feeds.vehicles.fresh).toBe(false);
    server.close();
  });
});
