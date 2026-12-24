import { describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { registerStaticV2Routes } from "../../../server/static-api";
import { IMMUTABLE_CACHE_CONTROL, REVALIDATE_CACHE_CONTROL } from "../../../server/static/contract";
import { buildStaticSnapshot } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";

function snapshotWithStops(version = "2026-JAN") {
  return buildStaticSnapshot({
    feedInfo: `feed_version\n${version}\n`,
    shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\ns1,40.001,-83.0,2\n",
    trips:
      "route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n" +
      "001,S,T1,Downtown,0,s1\n001,S,T2,East,1,s1\n",
    routes: "route_id,route_short_name\n001,1\n002,2\n",
    stopTimes: "trip_id,stop_id,stop_sequence\nT1,S1,1\nT1,S2,2\nT2,S2,1\n",
    stops:
      "stop_id,stop_name,stop_lat,stop_lon\n" +
      "S1,Main St,39.96,-83.0\nS2,High St,39.97,-83.01\nS3,Unused,40.0,-82.9\n",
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

describe("GET /api/v2/static/stops", () => {
  it("serves a versioned stop bundle with immutable Cache-Control", async () => {
    const { store, server, url } = await serve();
    store.set(snapshotWithStops());
    const response = await fetch(`${url}/api/v2/static/stops?version=2026-JAN`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(IMMUTABLE_CACHE_CONTROL);
    expect(body.staticVersion).toBe("2026-JAN");
    expect(body.routeStops["001"]).toEqual(["S1", "S2"]);
    expect(body.routeStops["002"]).toEqual([]);
    expect(body.stops.S1).toEqual({ stopName: "Main St", lat: 39.96, lon: -83 });
    expect(body.stops.S3).toBeUndefined();
    server.close();
  });

  it("returns 404 for an unknown stop bundle version", async () => {
    const { store, server, url } = await serve();
    store.set(snapshotWithStops());
    const response = await fetch(`${url}/api/v2/static/stops?version=nope`);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe(REVALIDATE_CACHE_CONTROL);
    server.close();
  });

  it("returns 404 when the loaded snapshot has no stops bundle", async () => {
    const { store, server, url } = await serve();
    store.set(
      buildStaticSnapshot({
        feedInfo: "feed_version\n2026-JAN\n",
        shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\n",
        trips: "route_id,service_id,trip_id,direction_id,shape_id\n001,S,T1,0,s1\n",
        routes: "route_id,route_short_name\n001,1\n",
      })
    );
    const response = await fetch(`${url}/api/v2/static/stops?version=2026-JAN`);
    expect(response.status).toBe(404);
    server.close();
  });
});
