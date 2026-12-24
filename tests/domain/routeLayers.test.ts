import { describe, expect, it } from "vitest";
import {
  collectOverviewShapes,
  collectRouteShapes,
  collectRouteStops,
} from "../../client/src/domain/routeLayers";
import { fixtureShapeBundle, fixtureStopBundle } from "../../client/src/transport/fixtureStatic";
import type { ShapeBundleV2, StopBundleV2 } from "../../shared/contract";

const syntheticShapes: ShapeBundleV2 = {
  v: 2,
  staticVersion: "v-test",
  shapes: {
    a: { lon: [-83, -83.01], lat: [39.96, 39.97], cumM: [0, 1200] },
    b: { lon: [-83.02, -83.03], lat: [39.95, 39.94], cumM: [0, 1100] },
    c: { lon: [-82.9, -82.91], lat: [40.0, 40.01], cumM: [0, 900] },
  },
  routeShapes: {
    "001": [
      { shapeId: "a", directionId: 0 },
      { shapeId: "b", directionId: 0 },
      { shapeId: "c", directionId: 1 },
    ],
    "002": [{ shapeId: "c", directionId: 0 }],
  },
};

const syntheticStops: StopBundleV2 = {
  v: 2,
  staticVersion: "v-test",
  stops: {
    A: { stopName: "First", lat: 39.96, lon: -83 },
    B: { stopName: "Second", lat: 39.97, lon: -83.01 },
  },
  routeStops: { "001": ["A", "B"], "002": [], "404": ["MISSING"] },
};

describe("route layer geometry selection", () => {
  it("returns every shape and both directions for the selected route", () => {
    const geometry = collectRouteShapes(syntheticShapes, "001", "00205B", "1");
    expect(geometry.map((shape) => shape.shapeId)).toEqual(["a", "b", "c"]);
    expect(geometry.map((shape) => shape.directionId)).toEqual([0, 0, 1]);
    expect(new Set(geometry.map((shape) => shape.directionId))).toEqual(new Set([0, 1]));
    expect(geometry[0].points).toEqual([
      { lat: 39.96, lon: -83 },
      { lat: 39.97, lon: -83.01 },
    ]);
    expect(geometry[0].routeColor).toBe("00205B");
  });

  it("keeps all 9 shapes of fixture route 010 without slicing", () => {
    const refs = fixtureShapeBundle.routeShapes["010"];
    const geometry = collectRouteShapes(fixtureShapeBundle, "010", "AF272F", "10");
    expect(refs.length).toBeGreaterThan(2);
    expect(geometry).toHaveLength(refs.length);
    expect(geometry.map((shape) => shape.shapeId)).toEqual(refs.map((ref) => ref.shapeId));
    expect(new Set(geometry.map((shape) => shape.directionId))).toEqual(new Set([0, 1]));
    expect(geometry.every((shape) => shape.points.length >= 2)).toBe(true);
  });

  it("returns an empty selection for missing routes or bundles", () => {
    expect(collectRouteShapes(null, "001", "00205B", "1")).toEqual([]);
    expect(collectRouteShapes(syntheticShapes, null, "00205B", "1")).toEqual([]);
    expect(collectRouteShapes(syntheticShapes, "999", "00205B", "999")).toEqual([]);
  });

  it("builds the overview from all other routes", () => {
    const overview = collectOverviewShapes(
      syntheticShapes,
      new Map([["001", "00205B"]]),
      "2563eb",
      "001"
    );
    expect(overview.map((shape) => shape.routeId)).toEqual(["002"]);
    expect(overview[0].routeColor).toBe("2563eb");
    expect(collectOverviewShapes(null, new Map(), "2563eb")).toEqual([]);
  });

  it("collects only the selected route's stops and skips unknown ids", () => {
    expect(collectRouteStops(syntheticStops, "001")).toEqual([
      { stopId: "A", stopName: "First", lat: 39.96, lon: -83 },
      { stopId: "B", stopName: "Second", lat: 39.97, lon: -83.01 },
    ]);
    expect(collectRouteStops(syntheticStops, "002")).toEqual([]);
    expect(collectRouteStops(syntheticStops, "404")).toEqual([]);
    expect(collectRouteStops(null, "001")).toEqual([]);
  });

  it("serves fixture route 008 stops at both directions' shared stop list", () => {
    const stops = collectRouteStops(fixtureStopBundle, "008");
    expect(stops.length).toBeGreaterThan(100);
    expect(stops.length).toBe(fixtureStopBundle.routeStops["008"].length);
    expect(stops.every((stop) => stop.stopName.length > 0)).toBe(true);
  });
});
