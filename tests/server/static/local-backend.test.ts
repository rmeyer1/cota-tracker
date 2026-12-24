import { describe, expect, it } from "vitest";
import express from "express";
import path from "node:path";
import type { Server } from "node:http";
import { registerStaticV2Routes } from "../../../server/static-api";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";
import {
  shapeBundleV2Schema,
  stopBundleV2Schema,
  type ShapeBundleV2,
} from "../../../shared/contract";

const gtfsDir = path.resolve(import.meta.dirname, "..", "..", "..", "gtfs-data");

async function serveCommittedSnapshot() {
  const snapshot = loadStaticSnapshotFromDir(gtfsDir);
  expect(snapshot).not.toBeNull();
  const store = createStaticBundleStore();
  store.set(snapshot!);
  const app = express();
  registerStaticV2Routes(app, { store });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { snapshot: snapshot!, server, url: `http://127.0.0.1:${port}` };
}

describe("local static backend served from committed GTFS", () => {
  it("serves the same versioned shape and stop bundles the map consumes", async () => {
    const { snapshot, server, url } = await serveCommittedSnapshot();
    const version = encodeURIComponent(snapshot.staticVersion);
    const [shapesRes, stopsRes] = await Promise.all([
      fetch(`${url}/api/v2/static/shapes?version=${version}`),
      fetch(`${url}/api/v2/static/stops?version=${version}`),
    ]);
    expect(shapesRes.status).toBe(200);
    expect(stopsRes.status).toBe(200);
    const shapes = shapeBundleV2Schema.parse(await shapesRes.json());
    const stops = stopBundleV2Schema.parse(await stopsRes.json());
    expect(shapes.staticVersion).toBe(snapshot.staticVersion);
    expect(stops.staticVersion).toBe(snapshot.staticVersion);
    expectAllDirectionsAndStops(shapes, stops.routeStops);
    server.close();
  });
});

function expectAllDirectionsAndStops(
  shapes: ShapeBundleV2,
  routeStops: Record<string, string[]>
): void {
  const refs = shapes.routeShapes["008"];
  expect(refs.length).toBeGreaterThan(2);
  expect(new Set(refs.map((ref) => ref.directionId))).toEqual(new Set([0, 1]));
  expect(routeStops["008"].length).toBeGreaterThan(100);
  for (const routeId of Object.keys(shapes.routeShapes)) {
    expect(routeStops[routeId], `route ${routeId}`).toBeDefined();
  }
}
