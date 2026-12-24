import { describe, expect, it } from "vitest";
import {
  bearingDegrees,
  destinationPoint,
  haversineMeters,
  shortestArcDegrees,
} from "../../client/src/domain/geo";
import {
  pointAtDistance,
  prepareShape,
  projectOntoShape,
  shapeLength,
  tangentAtDistance,
} from "../../client/src/domain/shape";
import { makeCornerGeometry, makeLineGeometry, pointEastOf } from "./helpers";

const LAT = 40.0;
const LON = -83.0;

describe("geo", () => {
  it("computes haversine distances to within 0.5% on a known degree span", () => {
    expect(haversineMeters(40, -83, 40, -83)).toBe(0);
    const oneDegLat = haversineMeters(40, -83, 41, -83);
    expect(oneDegLat).toBeGreaterThan(111_000);
    expect(oneDegLat).toBeLessThan(111_400);
  });

  it("returns compass bearings and shortest arc deltas", () => {
    expect(bearingDegrees(40, -83, 40, -82.999)).toBeGreaterThan(85);
    expect(bearingDegrees(40, -83, 40, -82.999)).toBeLessThan(95);
    expect(bearingDegrees(40, -83, 40.001, -83)).toBeLessThan(1);
    expect(shortestArcDegrees(350, 10)).toBe(20);
    expect(shortestArcDegrees(10, 350)).toBe(-20);
  });

  it("projects a destination point at a given bearing and distance", () => {
    const origin = { lat: 40, lon: -83 };
    const target = destinationPoint(origin, 90, 100);
    expect(haversineMeters(origin.lat, origin.lon, target.lat, target.lon)).toBeCloseTo(100, 0);
  });
});

describe("shape", () => {
  it("rejects unusable geometries (too few points, mismatched lengths, NaN)", () => {
    expect(prepareShape(null)).toBeNull();
    expect(prepareShape({ lon: [-83], lat: [40], cumM: [0] })).toBeNull();
    expect(prepareShape({ lon: [-83, -82], lat: [40], cumM: [0, 1] })).toBeNull();
    expect(prepareShape({ lon: [-83, -82], lat: [40, Number.NaN], cumM: [0, 1] })).toBeNull();
    expect(prepareShape({ lon: [-83, -83], lat: [40, 40], cumM: [0, 0] })).toBeNull();
  });

  it("indexes a line by cumulative metres and returns points and tangents", () => {
    const shape = prepareShape(makeLineGeometry(LAT, LON, 1000, 100))!;
    expect(shape).not.toBeNull();
    expect(shapeLength(shape)).toBeGreaterThan(950);
    const mid = pointAtDistance(shape, 500);
    const expected = pointEastOf(LAT, LON, 500);
    expect(haversineMeters(mid.lat, mid.lon, expected.lat, expected.lon)).toBeLessThan(2);
    const tangent = tangentAtDistance(shape, 500);
    expect(Math.abs(shortestArcDegrees(tangent, 90))).toBeLessThan(2);
  });

  it("projects a query point onto the nearest segment, not just the nearest vertex", () => {
    const shape = prepareShape(makeLineGeometry(LAT, LON, 1000, 200))!;
    const offLine = pointEastOf(LAT, LON, 350);
    const query = destinationPoint(offLine, 0, 12); // 12 m north of the segment midpoint
    const projection = projectOntoShape(shape, query);
    expect(projection.distanceM).toBeGreaterThan(11);
    expect(projection.distanceM).toBeLessThan(13);
    expect(projection.s).toBeGreaterThan(340);
    expect(projection.s).toBeLessThan(360);
  });

  it("projects a corner query onto the corner vertex and measures polyline distance", () => {
    const shape = prepareShape(makeCornerGeometry(LAT, LON))!;
    const corner = pointEastOf(LAT, LON, 400);
    const projection = projectOntoShape(shape, corner);
    expect(projection.distanceM).toBeLessThan(1);
    const nearCorner = destinationPoint(corner, 315, 70);
    expect(projectOntoShape(shape, nearCorner).distanceM).toBeGreaterThan(20);
  });
});
