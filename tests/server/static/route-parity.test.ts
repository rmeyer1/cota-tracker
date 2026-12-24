import fs from "node:fs";
import path from "node:path";
import express from "express";
import type { Server } from "node:http";
import { describe, expect, it } from "vitest";
import { registerStaticRoutes } from "../../../server/delivery/staticRoutes";
import { decodeVehicleFeed } from "../../../server/gtfs-realtime-decoders";
import type { RawVehiclePosition } from "../../../server/gtfs-realtime-types";
import { registerStaticV2Routes } from "../../../server/static-api";
import { buildStaticSnapshot, loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore, type StaticBundleSet } from "../../../server/static/store";
import { registerRealtimeV2Routes } from "../../../server/v2/delivery";

const fixturesDir = path.resolve(import.meta.dirname, "..", "..", "fixtures");
const feedsDir = path.join(fixturesDir, "vehicle-feeds");
const sep07 = loadStaticSnapshotFromDir(path.join(fixturesDir, "gtfs-current"))!;

const feedFiles = fs.readdirSync(feedsDir).filter((name) => name.endsWith(".pb")).sort();
const capturedVehicles: RawVehiclePosition[] = feedFiles.flatMap(
  (name) => decodeVehicleFeed(fs.readFileSync(path.join(feedsDir, name))).items
);

interface ServeOptions {
  snapshot?: StaticBundleSet;
  vehicles?: RawVehiclePosition[];
}

async function serve(options: ServeOptions = {}) {
  const store = createStaticBundleStore();
  store.set(options.snapshot ?? sep07);
  const app = express();
  registerStaticRoutes(app, { store });
  registerStaticV2Routes(app, { store });
  registerRealtimeV2Routes(app, {
    store,
    rawVehicles: () => options.vehicles ?? capturedVehicles,
    rawTripUpdates: () => [],
    lastVehicleFetchTime: () => 1798105099000,
    lastTripUpdatesFetchTime: () => 0,
    now: () => 1798105104943,
  });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { server, url: `http://127.0.0.1:${port}` };
}

interface ParitySources {
  catalog: Set<string>;
  vehicleRoutes: Set<string>;
  tripRoutes: Set<string>;
  missingVehicles: string[];
  missingTrips: string[];
}

function missingFrom(catalog: Set<string>, routeIds: Iterable<string>): string[] {
  return [...new Set(routeIds)].filter((routeId) => !catalog.has(routeId)).sort();
}

async function readParity(url: string): Promise<ParitySources> {
  const [routesResponse, vehiclesResponse, tripsResponse] = await Promise.all([
    fetch(`${url}/api/routes`),
    fetch(`${url}/api/v2/vehicles`),
    fetch(`${url}/api/v2/static/trips`),
  ]);
  expect(routesResponse.status).toBe(200);
  expect(vehiclesResponse.status).toBe(200);
  expect(tripsResponse.status).toBe(200);
  const routesBody = await routesResponse.json();
  const vehiclesBody = await vehiclesResponse.json();
  const tripsBody = await tripsResponse.json();
  const catalog = new Set<string>(routesBody.routes.map((row: { routeId: string }) => row.routeId));
  const vehicleRoutes = new Set<string>(
    vehiclesBody.vehicles.map((fix: { routeId: string }) => fix.routeId)
  );
  const tripRoutes = new Set<string>(
    Object.values(tripsBody.trips).map((trip) => (trip as { routeId: string }).routeId)
  );
  return {
    catalog,
    vehicleRoutes,
    tripRoutes,
    missingVehicles: missingFrom(catalog, vehicleRoutes),
    missingTrips: missingFrom(catalog, tripRoutes),
  };
}

function syntheticSnapshot(tripRouteId: string): StaticBundleSet {
  return buildStaticSnapshot({
    feedInfo: "feed_version\nsynthetic\n",
    shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\ns1,40.001,-83.0,2\n",
    trips: `route_id,service_id,trip_id,trip_headsign,direction_id,shape_id\n${tripRouteId},S,T1,Downtown,0,s1\n`,
    routes: "route_id,route_short_name,route_long_name\n001,1,Only Catalog Route\n",
  });
}

describe("cross-source route parity with /api/routes", () => {
  it("keeps every live vehicle and trip routeId in the SEP-07 routes catalog", async () => {
    const { server, url } = await serve();
    const parity = await readParity(url);
    expect(parity.catalog.size).toBe(43);
    expect(parity.catalog.has("030")).toBe(true);
    expect(parity.catalog.has("152")).toBe(true);
    expect(feedFiles).toHaveLength(21);
    expect(parity.vehicleRoutes.size).toBeGreaterThan(10);
    expect(parity.vehicleRoutes.has("030")).toBe(true);
    expect(parity.tripRoutes.has("030")).toBe(true);
    expect(parity.missingVehicles).toEqual([]);
    expect(parity.missingTrips).toEqual([]);
    server.close();
  });

  it("reports a live vehicle whose routeId is missing from /api/routes", async () => {
    const ghost: RawVehiclePosition = {
      ...capturedVehicles[0],
      vehicleId: "ghost-999",
      tripId: null,
      routeId: "999",
    };
    const { server, url } = await serve({ vehicles: [...capturedVehicles, ghost] });
    const parity = await readParity(url);
    expect(parity.missingVehicles).toEqual(["999"]);
    expect(parity.missingTrips).toEqual([]);
    server.close();
  });

  it("reports a trip whose routeId is missing from /api/routes", async () => {
    const { server, url } = await serve({ snapshot: syntheticSnapshot("999"), vehicles: [] });
    const parity = await readParity(url);
    expect([...parity.catalog]).toEqual(["001"]);
    expect(parity.tripRoutes).toEqual(new Set(["999"]));
    expect(parity.missingTrips).toEqual(["999"]);
    expect(parity.missingVehicles).toEqual([]);
    server.close();
  });
});
