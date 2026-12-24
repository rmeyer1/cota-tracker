import { describe, expect, it } from "vitest";
import { normalizeRouteColor } from "../../client/src/map/color";
import { buildRouteGeoJson } from "../../client/src/map/routeGeoJson";

describe("route GeoJSON", () => {
  it("converts lat/lon route points to GeoJSON [lon, lat] coordinates", () => {
    const result = buildRouteGeoJson([
      {
        routeId: "001",
        routeColor: "e31e24",
        routeName: "1",
        points: [
          { lat: 39.96, lon: -82.99 },
          { lat: 39.97, lon: -83.0 },
        ],
      },
    ]);
    expect(result.type).toBe("FeatureCollection");
    expect(result.features).toHaveLength(1);
    expect(result.features[0].properties).toEqual({
      color: "#e31e24",
      routeId: "001",
      directionId: null,
    });
    expect(result.features[0].geometry).toEqual({
      type: "LineString",
      coordinates: [
        [-82.99, 39.96],
        [-83.0, 39.97],
      ],
    });
  });

  it("skips shapes with fewer than two points", () => {
    const result = buildRouteGeoJson([
      { routeId: "1", routeColor: "2563eb", routeName: "1", points: [] },
      {
        routeId: "2",
        routeColor: "",
        routeName: "2",
        points: [{ lat: 39.96, lon: -82.99 }],
      },
    ]);
    expect(result.features).toEqual([]);
  });

  it("normalizes route colors with a fallback", () => {
    expect(normalizeRouteColor("abcdef")).toBe("#abcdef");
    expect(normalizeRouteColor("#abcdef")).toBe("#abcdef");
    expect(normalizeRouteColor("")).toBe("#2563eb");
    expect(normalizeRouteColor(undefined)).toBe("#2563eb");
  });
});
