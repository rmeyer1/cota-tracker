import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";

const gtfsDir = path.resolve(import.meta.dirname, "..", "..", "..", "gtfs-data");

function isNonDecreasing(values: number[]): boolean {
  return values.every((value, i) => i === 0 || value >= values[i - 1]);
}

describe("committed gtfs-data smoke check", () => {
  const snapshot = loadStaticSnapshotFromDir(gtfsDir);

  it("loads the committed COTA feed into a v2 snapshot", () => {
    expect(snapshot).not.toBeNull();
    expect(Object.keys(snapshot!.shapes.shapes).length).toBeGreaterThan(100);
    expect(Object.keys(snapshot!.shapes.routeShapes).length).toBeGreaterThanOrEqual(42);
    expect(Object.keys(snapshot!.trips.trips).length).toBeGreaterThan(5000);
  });

  it("feeds feed_info version as staticVersion", () => {
    expect(snapshot!.staticVersion).toBe("2026-JAN-05-BB_20251230");
    expect(snapshot!.shapes.staticVersion).toBe(snapshot!.staticVersion);
    expect(snapshot!.trips.staticVersion).toBe(snapshot!.staticVersion);
  });

  it("has monotonic non-decreasing cumM for every shape", () => {
    for (const [shapeId, series] of Object.entries(snapshot!.shapes.shapes)) {
      expect(series.cumM.length, shapeId).toBe(series.lat.length);
      expect(series.cumM.length, shapeId).toBe(series.lon.length);
      expect(series.cumM[0], shapeId).toBe(0);
      expect(isNonDecreasing(series.cumM), shapeId).toBe(true);
    }
  });

  it("includes a route's shapes for both directions without truncation", () => {
    const routeShapes = snapshot!.shapes.routeShapes;
    const counts = Object.values(routeShapes).map((entries) => entries.length);
    expect(Math.max(...counts)).toBeGreaterThan(2);
  });

  it("maps every trip's shapeId to an indexed shape", () => {
    for (const [tripId, trip] of Object.entries(snapshot!.trips.trips)) {
      if (trip.shapeId === null) continue;
      expect(snapshot!.shapes.shapes[trip.shapeId], `${tripId} -> ${trip.shapeId}`).toBeDefined();
    }
  });
});
