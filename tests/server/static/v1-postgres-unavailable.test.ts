import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import path from "node:path";
import type { Server } from "node:http";

const mockState = vi.hoisted(() => ({ calls: [] as string[], mode: "stale" as "stale" | "reject" }));

vi.mock("../../../server/storage", () => {
  const staleRoutes = Array.from({ length: 42 }, (_, i) => ({
    routeId: String(i + 1).padStart(3, "0"),
    routeShortName: String(i + 1),
    routeLongName: "JAN-05",
    routeColor: "000000",
    routeTextColor: "FFFFFF",
    routeType: 3,
  }));
  const call = (name: string, stale: () => unknown) => async () => {
    mockState.calls.push(name);
    if (mockState.mode === "reject") throw new Error(`Postgres unavailable: ${name}`);
    return stale();
  };
  return {
    storage: {
      getAllRoutes: call("getAllRoutes", () => staleRoutes),
      getRoute: call("getRoute", () => staleRoutes[0]),
      getAllStops: call("getAllStops", () => []),
      getStop: call("getStop", () => undefined),
      getStopsNearby: call("getStopsNearby", () => []),
      getTripsByRoute: call("getTripsByRoute", () => []),
      getShape: call("getShape", () => []),
      hasData: call("hasData", () => true),
    },
    pool: {
      query: call("query", () => ({ rows: [] })),
      end: async () => {},
    },
  };
});

import { registerStaticRoutes } from "../../../server/delivery/staticRoutes";
import { registerEtaRoutes } from "../../../server/delivery/etaRoutes";
import { STATIC_UNAVAILABLE_BODY } from "../../../server/delivery/staticAvailability";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";
import { storage } from "../../../server/storage";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;

async function serve(loaded: boolean) {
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
  return { server, url: `http://127.0.0.1:${port}` };
}

function assertBundleRoutes(body: any): void {
  expect(body.routes).toHaveLength(43);
  expect(body.routes.find((r: any) => r.routeId === "030").routeLongName).toBe("HILLIARD-OSU");
}

afterEach(() => {
  mockState.calls.length = 0;
  mockState.mode = "stale";
});

describe("v1 static routes with stale JAN-05 Postgres data", () => {
  it("serves SEP-07 routes, shapes, stops and ETA from the bundle", async () => {
    mockState.mode = "stale";
    expect((await storage.getAllRoutes()) as unknown[]).toHaveLength(42);
    mockState.calls.length = 0;

    const { server, url } = await serve(true);
    const routesBody = await (await fetch(`${url}/api/routes`)).json();
    assertBundleRoutes(routesBody);

    const detail = await (await fetch(`${url}/api/routes/030`)).json();
    expect(detail.route.routeLongName).toBe("HILLIARD-OSU");
    expect(Object.keys(detail.shapes).length).toBeGreaterThan(0);

    const stops = await (await fetch(`${url}/api/stops`)).json();
    expect(stops.stops).toHaveLength(2977);
    const nearby = await (await fetch(`${url}/api/stops/nearby?lat=39.9612&lon=-82.9988`)).json();
    expect(nearby.stops).toHaveLength(20);
    expect(nearby.stops[0].stopCode).toBe("6715");

    const eta = await fetch(`${url}/api/eta?lat=39.960323&lon=-82.999338&stopId=STAHIGW`);
    expect(eta.status).toBe(200);
    expect(mockState.calls).toEqual([]);
    server.close();
  });
});

describe("v1 static endpoints with Postgres failing", () => {
  it("answers 200 from the bundle and never touches storage", async () => {
    mockState.mode = "reject";
    await expect(storage.getAllRoutes()).rejects.toThrow("Postgres unavailable");
    mockState.calls.length = 0;

    const { server, url } = await serve(true);
    const paths = [
      "/api/routes",
      "/api/routes/030",
      "/api/stops",
      "/api/stops/HANMAIN",
      "/api/stops/nearby?lat=39.9612&lon=-82.9988",
      "/api/eta?lat=39.960323&lon=-82.999338&stopId=STAHIGW",
      "/api/eta?lat=39.960323&lon=-82.999338",
    ];
    for (const route of paths) {
      const response = await fetch(`${url}${route}`);
      expect(response.status, route).toBe(200);
    }
    expect(mockState.calls).toEqual([]);
    server.close();
  });

  it("answers a fast structured 503 before the bundle loads", async () => {
    const { server, url } = await serve(false);
    for (const route of ["/api/routes", "/api/routes/030", "/api/stops", "/api/eta?lat=39.96&lon=-83"]) {
      const response = await fetch(`${url}${route}`);
      expect(response.status, route).toBe(503);
      expect(await response.json(), route).toEqual(STATIC_UNAVAILABLE_BODY);
    }
    expect(mockState.calls).toEqual([]);
    server.close();
  });
});
