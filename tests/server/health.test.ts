import { describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { dbHealthCheck, redisHealthCheck, type RedisProbe } from "../../server/health";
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

describe("dbHealthCheck", () => {
  it("reports Postgres and PostGIS version on success", async () => {
    const ok = await dbHealthCheck({
      query: async () => ({ rows: [{ ok: 1, postgis: "3.4.0" }] }),
    });
    expect(ok.ok).toBe(true);
    expect(ok.postgis).toBe("3.4.0");
    expect(typeof ok.latencyMs).toBe("number");
  });

  it("reports connection refused separately from a healthy DB", async () => {
    const down = await dbHealthCheck({
      query: () => Promise.reject({ code: "ECONNREFUSED", message: "connect ECONNREFUSED" }),
    });
    expect(down.ok).toBe(false);
    expect(down.code).toBe("DB_CONNECTION_ERROR");
  });

  it("bounds a never-resolving query with DB_QUERY_TIMEOUT", async () => {
    const hang = await dbHealthCheck({ query: () => new Promise(() => {}) }, 50);
    expect(hang.ok).toBe(false);
    expect(hang.code).toBe("DB_QUERY_TIMEOUT");
  });

  it("does not fail when PostGIS is absent", async () => {
    const result = await dbHealthCheck({
      query: async () => ({ rows: [{ ok: 1, postgis: null }] }),
    });
    expect(result.ok).toBe(true);
    expect(result.postgis).toBeNull();
  });
});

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

describe("/api/status", () => {
  it("reports DB and Redis health separately and returns 200 when DB is healthy", async () => {
    const app = express();
    registerStatusRoute(app, {
      dbHealth: async () => ({ ok: true, latencyMs: 2, postgis: "3.4.0" }),
      redisHealth: async () => ({ ok: true, configured: true, latency: 1 }),
      staticStatus: () => staticLoaded(true),
    });
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.db).toEqual({ ok: true, latencyMs: 2, postgis: "3.4.0" });
    expect(body.redis).toEqual({ ok: true, configured: true, latency: 1 });
    expect(body.gtfsLoaded).toBe(true);
    server.close();
  });

  it("returns the same status body with 503 and Retry-After when the DB is down", async () => {
    const app = express();
    registerStatusRoute(app, {
      dbHealth: async () => ({ ok: false, code: "DB_CONNECTION_ERROR", error: "Database unavailable" }),
      redisHealth: async () => ({ ok: false, configured: false, error: "REDIS_URL not configured" }),
      staticStatus: () => staticLoaded(true),
    });
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(body.status).toBe("degraded");
    expect(body.db.ok).toBe(false);
    expect(body.db.code).toBe("DB_CONNECTION_ERROR");
    expect(body.redis.ok).toBe(false);
    expect(body.gtfsLoaded).toBe(true);
    server.close();
  });
});
