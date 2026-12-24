import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { stopBundleV2Schema } from "../../../shared/contract";

const gtfsDir = path.resolve(import.meta.dirname, "..", "..", "..", "gtfs-data");
const snapshot = loadStaticSnapshotFromDir(gtfsDir);

describe("committed gtfs-data stop bundle", () => {
  it("builds and validates stops aligned with the local Postgres static version", () => {
    expect(snapshot?.stops).toBeDefined();
    const parsed = stopBundleV2Schema.parse(snapshot!.stops);
    expect(parsed.staticVersion).toBe(snapshot!.staticVersion);
    expect(Object.keys(parsed.stops).length).toBeGreaterThan(2000);
    expect(Object.keys(parsed.routeStops).length).toBeGreaterThanOrEqual(42);
  });

  it("keeps both directions and all shapes for multi-shape routes", () => {
    const routeShapes = snapshot!.shapes.routeShapes;
    const directions = (id: string) => new Set((routeShapes[id] ?? []).map((ref) => ref.directionId));
    expect(Math.max(...Object.values(routeShapes).map((refs) => refs.length))).toBeGreaterThan(2);
    const route008 = directions("008");
    expect(route008).toEqual(new Set([0, 1]));
  });

  it("indexes served stops per route matching stop_times-derived stop ids", () => {
    const stops = snapshot!.stops!.routeStops;
    expect(stops["001"].length).toBeGreaterThan(100);
    expect(stops["008"].length).toBeGreaterThan(100);
    expect(stops["001"]).toContain("220OLEN");
    for (const stopId of stops["001"]) {
      expect(snapshot!.stops!.stops[stopId]).toBeDefined();
    }
  });

  it("retains routes without trips in the index as empty stop lists", () => {
    for (const routeId of ["141", "152", "201", "202"]) {
      expect(snapshot!.stops!.routeStops[routeId]).toEqual([]);
    }
  });
});
