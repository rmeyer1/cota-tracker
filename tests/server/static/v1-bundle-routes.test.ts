import { describe, expect, it } from "vitest";
import express from "express";
import path from "node:path";
import type { Server } from "node:http";
import { registerStaticRoutes } from "../../../server/delivery/staticRoutes";
import { registerEtaRoutes } from "../../../server/delivery/etaRoutes";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";
import { STATIC_UNAVAILABLE_BODY } from "../../../server/delivery/staticAvailability";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;

async function serve(loaded = true) {
  const store = createStaticBundleStore();
  if (loaded) store.set(snapshot);
  const app = express();
  registerStaticRoutes(app, { store });
  registerEtaRoutes(app, { store });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { store, server, url: `http://127.0.0.1:${port}` };
}

describe("v1 static routes from the SEP-07 bundle", () => {
  it("lists all 43 routes including 030 with SEP-07 names and colors", async () => {
    const { server, url } = await serve();
    const response = await fetch(`${url}/api/routes`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.routes).toHaveLength(43);
    expect(body.routes.find((r: any) => r.routeId === "030")).toEqual({
      routeId: "030",
      routeShortName: "30",
      routeLongName: "HILLIARD-OSU",
      routeColor: "00205B",
      routeTextColor: "FFFFFF",
      routeType: 3,
    });
    expect(body.routes.find((r: any) => r.routeId === "005").routeColor).toBe("00205B");
    expect(response.headers.get("cache-control")).toContain("s-maxage=15");
    server.close();
  });

  it("returns 030 with non-empty SEP-07 shapes and 404 for unknown routes", async () => {
    const { server, url } = await serve();
    const response = await fetch(`${url}/api/routes/030`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.route.routeLongName).toBe("HILLIARD-OSU");
    expect(body.shapes["57605"].length).toBe(80);
    expect(body.shapes["57605"][0]).toEqual({ lat: expect.any(Number), lon: expect.any(Number) });

    const missing = await fetch(`${url}/api/routes/NOPE`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Route not found" });
    server.close();
  });
});

describe("v1 stops from the SEP-07 bundle", () => {
  it("serves all 2,977 stops with stopCode and bbox filtering", async () => {
    const { server, url } = await serve();
    const response = await fetch(`${url}/api/stops`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.stops).toHaveLength(2977);
    expect(body.stops[0]).toMatchObject({
      stopId: "HANMAIN",
      stopName: "HANSON ST & E MAIN ST",
      stopLat: 39.956658,
      stopLon: -82.779026,
      stopCode: "36",
    });
    const bbox = await (
      await fetch(`${url}/api/stops?minLat=39.956&maxLat=39.957&minLon=-82.78&maxLon=-82.778`)
    ).json();
    expect(bbox.stops.map((s: any) => s.stopId)).toContain("HANMAIN");
    server.close();
  });

  it("serves single stops, nearby results, and 400/404 errors", async () => {
    const { server, url } = await serve();
    const single = await (await fetch(`${url}/api/stops/HANMAIN`)).json();
    expect(single.stop.stopCode).toBe("36");
    const nearby = await (await fetch(`${url}/api/stops/nearby?lat=39.9612&lon=-82.9988`)).json();
    expect(nearby.stops).toHaveLength(20);
    expect(nearby.stops[0]).toHaveProperty("distance");
    expect(nearby.stops[0]).toHaveProperty("stopCode");

    const missing = await fetch(`${url}/api/stops/NOPE`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Stop not found" });
    const bad = await fetch(`${url}/api/stops/nearby?lat=39.96`);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "lat and lon required" });
    server.close();
  });
});

describe("v1 eta resolved from the static bundle", () => {
  it("resolves stops, nearby stops and 404s unknown stops", async () => {
    const { server, url } = await serve();
    const nearby = await fetch(`${url}/api/eta?lat=39.9612&lon=-82.9988`);
    const body = await nearby.json();
    expect(nearby.status).toBe(200);
    expect(body.results).toHaveLength(5);
    expect(body.results[0].stop).toHaveProperty("stopId");

    const stopEta = await (await fetch(`${url}/api/eta?lat=39.9567&lon=-82.779&stopId=HANMAIN`)).json();
    expect(stopEta.stop.stopId).toBe("HANMAIN");
    expect(stopEta.etas).toEqual([]);

    const missing = await fetch(`${url}/api/eta?lat=39.96&lon=-83&stopId=NOPE`);
    expect(missing.status).toBe(404);
    server.close();
  });
});

describe("v1 static routes before the bundle loads", () => {
  it("returns a fast structured 503 instead of falling back to Postgres", async () => {
    const { server, url } = await serve(false);
    const paths = [
      "/api/routes",
      "/api/routes/030",
      "/api/stops",
      "/api/stops/HANMAIN",
      "/api/stops/nearby?lat=39.96&lon=-83",
      "/api/eta?lat=39.96&lon=-83",
      "/api/eta?lat=39.96&lon=-83&stopId=HANMAIN",
    ];
    for (const path of paths) {
      const started = Date.now();
      const response = await fetch(`${url}${path}`);
      expect(response.status, path).toBe(503);
      expect(Date.now() - started, path).toBeLessThan(500);
      expect(response.headers.get("retry-after"), path).toBe("5");
      expect(await response.json(), path).toEqual(STATIC_UNAVAILABLE_BODY);
    }
    server.close();
  });
});
