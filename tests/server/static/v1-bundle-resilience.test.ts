import { describe, expect, it } from "vitest";
import express from "express";
import path from "node:path";
import type { Server } from "node:http";
import { registerStaticRoutes } from "../../../server/delivery/staticRoutes";
import { registerEtaRoutes } from "../../../server/delivery/etaRoutes";
import { STATIC_UNAVAILABLE_BODY } from "../../../server/delivery/staticAvailability";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";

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

describe("v1 static delivery with no database configured", () => {
  it("serves routes, shapes, stops and ETA from the bundle", async () => {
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
    server.close();
  });

  it("answers a fast structured 503 before the bundle loads", async () => {
    const { server, url } = await serve(false);
    for (const route of ["/api/routes", "/api/routes/030", "/api/stops", "/api/eta?lat=39.96&lon=-83"]) {
      const response = await fetch(`${url}${route}`);
      expect(response.status, route).toBe(503);
      expect(await response.json(), route).toEqual(STATIC_UNAVAILABLE_BODY);
    }
    server.close();
  });
});
