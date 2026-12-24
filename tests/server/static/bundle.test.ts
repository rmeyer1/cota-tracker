import { describe, expect, it } from "vitest";
import { buildShapeBundle, buildTripBundle } from "../../../server/static/bundle";
import type { ShapePointRow, TripRow } from "../../../server/static/rows";

const shapeRows: ShapePointRow[] = [
  { shapeId: "s2", lat: 40.002, lon: -83.0, sequence: 2, distTraveled: 0.2224 },
  { shapeId: "s1", lat: 40.0, lon: -83.0, sequence: 1, distTraveled: 0 },
  { shapeId: "s2", lat: 40.0, lon: -83.0, sequence: 1, distTraveled: 0 },
  { shapeId: "s3", lat: 40.0, lon: -83.0, sequence: 1, distTraveled: null },
  { shapeId: "s1", lat: 40.002, lon: -83.0, sequence: 3, distTraveled: 0.2224 },
  { shapeId: "s1", lat: 40.001, lon: -83.0, sequence: 2, distTraveled: 0.1112 },
];

const tripRows: TripRow[] = [
  { tripId: "t1", routeId: "001", shapeId: "s1", directionId: 0, headsign: "Downtown" },
  { tripId: "t2", routeId: "001", shapeId: "s2", directionId: 0, headsign: "East" },
  { tripId: "t3", routeId: "001", shapeId: "s3", directionId: 1, headsign: "West" },
  { tripId: "t4", routeId: "001", shapeId: "s1", directionId: 0, headsign: "Duplicate shape" },
  { tripId: "t5", routeId: "002", shapeId: null, directionId: 0, headsign: null },
];

describe("buildShapeBundle", () => {
  it("sorts points by sequence and emits columnar lon/lat/cumM arrays", () => {
    const bundle = buildShapeBundle(shapeRows, tripRows, "v1");
    expect(bundle.v).toBe(2);
    expect(bundle.staticVersion).toBe("v1");
    expect(bundle.shapes.s1.lat).toEqual([40.0, 40.001, 40.002]);
    expect(bundle.shapes.s1.lon).toEqual([-83.0, -83.0, -83.0]);
    expect(bundle.shapes.s1.cumM).toEqual([0, 111.2, 222.4]);
  });

  it("includes every shape, even ones not referenced by a route", () => {
    const bundle = buildShapeBundle(shapeRows, tripRows, "v1");
    expect(Object.keys(bundle.shapes).sort()).toEqual(["s1", "s2", "s3"]);
  });

  it("keeps all shapes per route and direction without slicing", () => {
    const bundle = buildShapeBundle(shapeRows, tripRows, "v1", ["002"]);
    expect(bundle.routeShapes["001"]).toEqual([
      { shapeId: "s1", directionId: 0 },
      { shapeId: "s2", directionId: 0 },
      { shapeId: "s3", directionId: 1 },
    ]);
    expect(bundle.routeShapes["002"]).toEqual([]);
  });

  it("adds routes with no trips as empty shape lists when routeIds are supplied", () => {
    const bundle = buildShapeBundle(shapeRows, tripRows, "v1", ["002", "003", "001"]);
    expect(bundle.routeShapes["003"]).toEqual([]);
    expect(Object.keys(bundle.routeShapes).sort()).toEqual(["001", "002", "003"]);
  });

  it("clamps non-monotonic cumM output", () => {
    const messy: ShapePointRow[] = [
      { shapeId: "x", lat: 40.0, lon: -83.0, sequence: 1, distTraveled: 0 },
      { shapeId: "x", lat: 40.001, lon: -83.0, sequence: 2, distTraveled: 0.1 },
      { shapeId: "x", lat: 40.001, lon: -83.0, sequence: 3, distTraveled: 0.1 },
    ];
    const cumM = buildShapeBundle(messy, [], "v1").shapes.x.cumM;
    expect(cumM[2]).toBeGreaterThanOrEqual(cumM[1]);
  });
});

describe("buildTripBundle", () => {
  it("maps tripId to routeId, shapeId, directionId and headsign", () => {
    const bundle = buildTripBundle(tripRows, "v1");
    expect(bundle.v).toBe(2);
    expect(bundle.staticVersion).toBe("v1");
    expect(bundle.trips.t1).toEqual({
      routeId: "001",
      shapeId: "s1",
      directionId: 0,
      headsign: "Downtown",
    });
    expect(bundle.trips.t5).toEqual({
      routeId: "002",
      shapeId: null,
      directionId: 0,
      headsign: null,
    });
    expect(Object.keys(bundle.trips).sort()).toEqual(["t1", "t2", "t3", "t4", "t5"]);
  });
});
