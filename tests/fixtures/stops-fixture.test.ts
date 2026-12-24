import { describe, expect, it } from "vitest";
import rawRoutes from "../../client/src/fixtures/routes.v2.json";
import { fixtureShapeBundle, fixtureStopBundle } from "../../client/src/transport/fixtureStatic";
import { stopBundleV2Schema } from "../../shared/contract";

interface FixtureRouteRow {
  routeId: string;
  routeColor: string | null;
}

describe("stops.v2.json and routes.v2.json fixtures", () => {
  it("parses the stop bundle fixture and keeps it aligned with the shape fixture", () => {
    const parsed = stopBundleV2Schema.parse(fixtureStopBundle);
    expect(parsed.staticVersion).toBe(fixtureShapeBundle.staticVersion);
    expect(Object.keys(parsed.stops).length).toBeGreaterThan(2000);
    expect(Object.keys(parsed.routeStops).length).toBeGreaterThanOrEqual(42);
  });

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

  it("lists every COTA route with a color for map coloring and selection", () => {
    const rows = (rawRoutes as { routes: FixtureRouteRow[] }).routes;
    expect(rows).toHaveLength(42);
    expect(new Set(rows.map((row) => row.routeId)).size).toBe(42);
    expect(rows.every((row) => row.routeColor && /^[0-9A-Fa-f]{6}$/.test(row.routeColor))).toBe(
      true
    );
    const colors = new Set(rows.map((row) => row.routeColor));
    expect(colors).toEqual(new Set(["00205B", "007B4B", "AF272F", "402A16"]));
  });
});
