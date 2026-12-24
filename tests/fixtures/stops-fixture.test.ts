import { describe, expect, it } from "vitest";
import path from "node:path";
import rawRoutes from "../../client/src/fixtures/routes.v2.json";
import { fixtureShapeBundle, fixtureStopBundle } from "../../client/src/transport/fixtureStatic";
import { loadStaticSnapshotFromDir } from "../../server/static/snapshot";
import { stopBundleV2Schema } from "../../shared/contract";

interface FixtureRouteRow {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
}

const fixtureRoutes = (rawRoutes as { routes: FixtureRouteRow[] }).routes;
const fixtureRouteIds = fixtureRoutes.map((row) => row.routeId).sort();
const shapeRouteIds = Object.keys(fixtureShapeBundle.routeShapes).sort();
const sep07 = loadStaticSnapshotFromDir(path.resolve(import.meta.dirname, "gtfs-current"))!;
const sep07Routes = Object.values(sep07.routesCatalog).sort((a, b) =>
  a.routeId.localeCompare(b.routeId)
);

describe("stops.v2.json and routes.v2.json fixtures", () => {
  it("parses the stop bundle fixture and keeps it aligned with the shape fixture", () => {
    const parsed = stopBundleV2Schema.parse(fixtureStopBundle);
    expect(parsed.staticVersion).toBe(fixtureShapeBundle.staticVersion);
    expect(Object.keys(parsed.stops).length).toBeGreaterThan(2000);
    expect(Object.keys(parsed.routeStops).sort()).toEqual(fixtureRouteIds);
  });

  it("matches every SEP-07 stops.txt row", () => {
    const fixtureStops = fixtureStopBundle.stops;
    const mismatched = Object.entries(sep07.stopsIndex)
      .filter(([stopId, row]) => {
        const stop = fixtureStops[stopId];
        return (
          !stop ||
          stop.stopName !== row.stopName ||
          stop.lat !== row.stopLat ||
          stop.lon !== row.stopLon
        );
      })
      .map(([stopId]) => stopId);
    expect(Object.keys(fixtureStops).sort()).toEqual(Object.keys(sep07.stopsIndex).sort());
    expect(mismatched).toEqual([]);
  });
});

describe("SEP-07 route and stop fixture alignment", () => {
  it("references only indexed stops for every route", () => {
    for (const [routeId, stopIds] of Object.entries(fixtureStopBundle.routeStops)) {
      for (const stopId of stopIds) {
        expect(fixtureStopBundle.stops[stopId], `${routeId} -> ${stopId}`).toBeDefined();
      }
    }
  });

  it("serves both directions of the busiest fixture routes with many stops", () => {
    const routeId = "008";
    const directions = new Set(
      (fixtureShapeBundle.routeShapes[routeId] ?? []).map((ref) => ref.directionId)
    );
    expect(directions).toEqual(new Set([0, 1]));
    expect(fixtureStopBundle.routeStops[routeId].length).toBeGreaterThan(100);
  });

  it("keeps SEP-07 stops and served routes including 030", () => {
    expect(fixtureStopBundle.stops.HANMAIN).toEqual({
      stopName: "HANSON ST & E MAIN ST",
      lat: 39.956658,
      lon: -82.779026,
    });
    expect(fixtureStopBundle.routeStops["030"].length).toBeGreaterThan(0);
    expect(fixtureStopBundle.routeStops["141"].length).toBeGreaterThan(0);
    for (const routeId of ["152", "201", "202"]) {
      expect(fixtureStopBundle.routeStops[routeId]).toEqual([]);
    }
  });

  it("aligns every fixture route with SEP-07 routes and shape routeShapes keys", () => {
    expect(fixtureRouteIds).toEqual(shapeRouteIds);
    expect(fixtureRoutes).toEqual(sep07Routes);
    expect(fixtureRouteIds).toContain("030");
    expect(fixtureRoutes.find((row) => row.routeId === "030")).toEqual({
      routeId: "030",
      routeShortName: "30",
      routeLongName: "HILLIARD-OSU",
      routeColor: "00205B",
      routeTextColor: "FFFFFF",
      routeType: 3,
    });
  });

  it("lists every COTA route with a color for map coloring and selection", () => {
    expect(new Set(fixtureRoutes.map((row) => row.routeId)).size).toBe(fixtureRoutes.length);
    expect(
      fixtureRoutes.every((row) => row.routeColor && /^[0-9A-Fa-f]{6}$/.test(row.routeColor))
    ).toBe(true);
    const colors = new Set(fixtureRoutes.map((row) => row.routeColor));
    expect(colors).toEqual(new Set(["00205B", "007B4B", "AF272F", "402A16"]));
  });
});
