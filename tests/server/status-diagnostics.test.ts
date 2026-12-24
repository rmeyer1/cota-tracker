import express from "express";
import type { Server } from "node:http";
import { describe, expect, it } from "vitest";
import {
  FEED_STALE_AFTER_MS,
  describeFeed,
  describeWs,
} from "../../server/status-diagnostics";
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

const NOW_MS = 1_700_000_200_000;

describe("describeFeed", () => {
  it("reports null feed diagnostics before the first accepted feed", () => {
    expect(describeFeed(0, NOW_MS)).toEqual({
      feedTime: null,
      feedAgeMs: null,
      feedAgeSeconds: null,
      staleAfterMs: FEED_STALE_AFTER_MS,
      fresh: null,
    });
  });

  it("reports upstream feedTime in seconds and age from that feed time", () => {
    const feedTimeMs = NOW_MS - 30_000;
    const feed = describeFeed(feedTimeMs, NOW_MS);
    expect(feed.feedTime).toBe(Math.floor(feedTimeMs / 1000));
    expect(feed.feedAgeMs).toBe(30_000);
    expect(feed.feedAgeSeconds).toBe(30);
    expect(feed.fresh).toBe(true);
  });

  it("marks a feed older than the stale threshold as not fresh", () => {
    const feed = describeFeed(NOW_MS - FEED_STALE_AFTER_MS - 1_000, NOW_MS);
    expect(feed.fresh).toBe(false);
    expect(feed.feedAgeSeconds).toBe(91);
  });

  it("never reports a negative age for a feed timestamp ahead of local clock", () => {
    expect(describeFeed(NOW_MS + 5_000, NOW_MS).feedAgeMs).toBe(0);
  });
});

describe("describeWs", () => {
  it("sums v1 and v2 client counts while keeping each path separately", () => {
    expect(
      describeWs(
        { available: true, clientCount: 2 },
        { available: true, clientCount: 3 },
      ),
    ).toEqual({
      available: true,
      clientCount: 2,
      v2Available: true,
      v2ClientCount: 3,
      totalClientCount: 5,
    });
  });
});

const NO_WS = {
  available: false,
  clientCount: 0,
  v2Available: false,
  v2ClientCount: 0,
  totalClientCount: 0,
};

function healthyApp() {
  const feedTimeMs = NOW_MS - 12_000;
  const app = express();
  registerStatusRoute(app, {
    dbHealth: async () => ({ ok: true, latencyMs: 4, postgis: "3.4.0" }),
    redisHealth: async () => ({ ok: true, configured: true, latency: 2 }),
    hasData: async () => true,
    now: () => NOW_MS,
    feedTimeMs: () => feedTimeMs,
    tripFeedTimeMs: () => NOW_MS - 20_000,
    ws: () => ({
      available: true,
      clientCount: 1,
      v2Available: true,
      v2ClientCount: 2,
      totalClientCount: 3,
    }),
  });
  return { app, feedTimeMs };
}

describe("/api/status diagnostics", () => {
  it("exposes feed age, feedTime, WS counts and DB/Redis latency", async () => {
    const { app, feedTimeMs } = healthyApp();
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.feedTime).toBe(Math.floor(feedTimeMs / 1000));
    expect(body.feedAgeMs).toBe(12_000);
    expect(body.feedAgeSeconds).toBe(12);
    expect(body.feedFresh).toBe(true);
    expect(body.lastRealtimeUpdate).toBe(feedTimeMs);
    expect(body.feeds.vehicles.feedAgeMs).toBe(12_000);
    expect(body.feeds.tripUpdates.feedAgeMs).toBe(20_000);
    expect(body.ws).toEqual({
      available: true,
      clientCount: 1,
      v2Available: true,
      v2ClientCount: 2,
      totalClientCount: 3,
    });
    expect(body.latency).toEqual({ db: 4, redis: 2 });
    server.close();
  });

  it("keeps the 503 Retry-After contract while still reporting diagnostics", async () => {
    const app = express();
    registerStatusRoute(app, {
      dbHealth: async () => ({ ok: false, latencyMs: 1500, code: "DB_CONNECTION_ERROR" }),
      redisHealth: async () => ({ ok: false, configured: false, error: "REDIS_URL not configured" }),
      hasData: async () => true,
      now: () => NOW_MS,
      feedTimeMs: () => 0,
      tripFeedTimeMs: () => 0,
      ws: () => NO_WS,
    });
    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/status`);
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(body.status).toBe("degraded");
    expect(body.feedAgeMs).toBeNull();
    expect(body.latency).toEqual({ db: null, redis: null });
    server.close();
  });
});
