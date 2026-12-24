import { describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { registerStaticV2Routes } from "../../../server/static-api";
import { IMMUTABLE_CACHE_CONTROL, REVALIDATE_CACHE_CONTROL } from "../../../server/static/contract";
import { buildStaticSnapshot } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";

function snapshot(version: string, routeId = "001") {
  return buildStaticSnapshot({
    feedInfo: `feed_version\n${version}\n`,
    shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\ns1,40.001,-83.0,2\n",
    trips: `route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n${routeId},S,T1,Downtown,0,s1\n`,
    routes: `route_id,route_short_name\n${routeId},1\n`,
  });
}

async function serve(store = createStaticBundleStore()) {
  const app = express();
  registerStaticV2Routes(app, { store });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { store, server, url: `http://127.0.0.1:${port}` };
}

describe("GET /api/v2/static bundles", () => {
  it("returns 503 before any static bundle is loaded", async () => {
    const { server, url } = await serve();
    const response = await fetch(`${url}/api/v2/static/shapes`);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe(REVALIDATE_CACHE_CONTROL);
    server.close();
  });

});

describe("GET /api/v2/static/shapes with a loaded bundle", () => {
  it("serves versioned shape bundle with immutable Cache-Control and columnar shapes", async () => {
    const { store, server, url } = await serve();
    store.set(snapshot("2026-JAN"));
    const response = await fetch(`${url}/api/v2/static/shapes?version=2026-JAN`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(IMMUTABLE_CACHE_CONTROL);
    expect(body).toEqual({
      v: 2,
      staticVersion: "2026-JAN",
      shapes: { s1: { lon: [-83, -83], lat: [40, 40.001], cumM: [0, 111.195] } },
      routeShapes: { "001": [{ shapeId: "s1", directionId: 0 }] },
    });
    server.close();
  });

});

describe("GET /api/v2/static/trips and version fallbacks", () => {
  it("serves the trip index keyed by tripId with immutable Cache-Control", async () => {
    const { store, server, url } = await serve();
    store.set(snapshot("2026-JAN"));
    const response = await fetch(`${url}/api/v2/static/trips?version=2026-JAN`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(IMMUTABLE_CACHE_CONTROL);
    expect(body.trips.T1).toEqual({
      routeId: "001",
      shapeId: "s1",
      directionId: 0,
      headsign: "Downtown",
    });
    server.close();
  });

  it("serves the current bundle for an unversioned request with revalidating Cache-Control", async () => {
    const { store, server, url } = await serve();
    store.set(snapshot("2026-JAN"));
    const response = await fetch(`${url}/api/v2/static/shapes`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(REVALIDATE_CACHE_CONTROL);
    expect(body.staticVersion).toBe("2026-JAN");
    server.close();
  });

  it("returns 404 with the current version for an unknown version", async () => {
    const { store, server, url } = await serve();
    store.set(snapshot("2026-JAN"));
    const response = await fetch(`${url}/api/v2/static/trips?version=nope`);
    const body = await response.json();
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe(REVALIDATE_CACHE_CONTROL);
    expect(body.current).toBe("2026-JAN");
    server.close();
  });

  it("keeps the prior version addressable after a refresh swaps the current bundle", async () => {
    const { store, server, url } = await serve();
    store.set(snapshot("v1", "001"));
    store.set(snapshot("v2", "002"));
    const old = await fetch(`${url}/api/v2/static/shapes?version=v1`);
    const current = await fetch(`${url}/api/v2/static/shapes`);
    expect((await old.json()).routeShapes).toHaveProperty("001");
    expect((await current.json()).routeShapes).toHaveProperty("002");
    expect(old.headers.get("cache-control")).toBe(IMMUTABLE_CACHE_CONTROL);
    server.close();
  });
});
