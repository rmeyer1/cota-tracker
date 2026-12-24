import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { findNearbyStops, NEARBY_LIMIT } from "../../../server/static/nearby";
import type { StopsIndex } from "../../../server/static/stops";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;
const RAD = Math.PI / 180;

function referenceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function referenceNearby(index: StopsIndex, lat: number, lon: number, radiusKm: number) {
  return Object.values(index)
    .map((stop) => ({ ...stop, distance: referenceMeters(lat, lon, stop.stopLat, stop.stopLon) }))
    .filter((stop) => stop.distance <= radiusKm * 1000)
    .sort((a, b) => a.distance - b.distance || a.stopId.localeCompare(b.stopId))
    .slice(0, NEARBY_LIMIT);
}

const tinyIndex: StopsIndex = {
  A: { stopId: "A", stopName: "A", stopLat: 40.0, stopLon: -83.0, stopCode: "1" },
  B: { stopId: "B", stopName: "B", stopLat: 40.001, stopLon: -83.0, stopCode: "2" },
  C: { stopId: "C", stopName: "C", stopLat: 40.05, stopLon: -83.0, stopCode: "3" },
};

describe("findNearbyStops", () => {
  it("filters by radius km, sorts by distance ascending and keeps stopCode", () => {
    const result = findNearbyStops(tinyIndex, 40.0, -83.0, 0.5);
    expect(result.map((s) => s.stopId)).toEqual(["A", "B"]);
    expect(result[0].stopCode).toBe("1");
    expect(result[0].distance).toBe(0);
    expect(result[1].distance).toBeGreaterThan(100);
    expect(result[1].distance).toBeLessThan(120);
  });

  it("caps results at 20 and handles invalid inputs", () => {
    expect(findNearbyStops(snapshot.stopsIndex, 39.9612, -82.9988, 5)).toHaveLength(20);
    expect(findNearbyStops(snapshot.stopsIndex, Number.NaN, -82.9988)).toEqual([]);
    expect(findNearbyStops(snapshot.stopsIndex, 39.9612, -82.9988, -1)).toEqual([]);
    expect(findNearbyStops({}, 39.9612, -82.9988)).toEqual([]);
  });

  it("matches the PostGIS spherical reference on fixed coordinates", () => {
    const coords: Array<[number, number, number]> = [
      [39.9612, -82.9988, 0.5],
      [39.956658, -82.779026, 0.5],
      [40.0, -83.0, 1.0],
    ];
    for (const [lat, lon, radius] of coords) {
      const actual = findNearbyStops(snapshot.stopsIndex, lat, lon, radius);
      const expected = referenceNearby(snapshot.stopsIndex, lat, lon, radius);
      expect(actual.map((s) => s.stopId), `${lat},${lon}`).toEqual(expected.map((s) => s.stopId));
      actual.forEach((stop, i) => {
        expect(Math.abs(stop.distance - expected[i].distance)).toBeLessThan(0.01);
      });
    }
  });

  it("scans ~3k stops well under 1 ms per call", () => {
    const calls = 500;
    const started = process.hrtime.bigint();
    for (let i = 0; i < calls; i++) {
      findNearbyStops(snapshot.stopsIndex, 39.9612, -82.9988, 0.5);
    }
    const avgMs = Number(process.hrtime.bigint() - started) / 1e6 / calls;
    expect(avgMs).toBeLessThan(1);
  });
});
