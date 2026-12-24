import { describe, expect, it } from "vitest";
import { buildCumulativeDistances, haversineMeters } from "../../../server/static/geo";

function isMonotonic(values: number[]): boolean {
  return values.every((value, i) => i === 0 || value >= values[i - 1]);
}

describe("haversineMeters", () => {
  it("returns zero for identical points and ~111 km for one degree of latitude", () => {
    expect(haversineMeters({ lat: 40, lon: -83 }, { lat: 40, lon: -83 })).toBe(0);
    const oneDegree = haversineMeters({ lat: 40, lon: -83 }, { lat: 41, lon: -83 });
    expect(oneDegree).toBeGreaterThan(110_000);
    expect(oneDegree).toBeLessThan(112_000);
  });
});

describe("buildCumulativeDistances", () => {
  it("returns empty for no points and [0] for one point", () => {
    expect(buildCumulativeDistances([])).toEqual([]);
    expect(buildCumulativeDistances([{ lat: 40, lon: -83 }])).toEqual([0]);
  });

});

describe("buildCumulativeDistances with shape_dist_traveled", () => {
  it("uses shape_dist_traveled in meters when present and monotonic", () => {
    const points = [
      { lat: 40.0, lon: -83.0, distTraveled: 0 },
      { lat: 40.001, lon: -83.0, distTraveled: 111 },
      { lat: 40.002, lon: -83.0, distTraveled: 222 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(cumM).toEqual([0, 111, 222]);
  });

  it("converts kilometer shape_dist_traveled (COTA convention) to meters", () => {
    const points = [
      { lat: 40.0, lon: -83.0, distTraveled: 0 },
      { lat: 40.003, lon: -83.0, distTraveled: 0.333 },
      { lat: 40.006, lon: -83.0, distTraveled: 0.666 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(cumM[0]).toBe(0);
    expect(cumM[2]).toBeCloseTo(666, 0);
  });

});

describe("buildCumulativeDistances fallback and clamping", () => {
  it("falls back to haversine when shape_dist_traveled is absent", () => {
    const points = [
      { lat: 40.0, lon: -83.0 },
      { lat: 40.001, lon: -83.0 },
      { lat: 40.002, lon: -83.0 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(cumM[0]).toBe(0);
    expect(isMonotonic(cumM)).toBe(true);
    expect(cumM[2]).toBeGreaterThan(220);
    expect(cumM[2]).toBeLessThan(225);
  });

});

describe("buildCumulativeDistances invalid shape_dist_traveled", () => {
  it("falls back to haversine when shape_dist_traveled decreases", () => {
    const points = [
      { lat: 40.0, lon: -83.0, distTraveled: 0 },
      { lat: 40.001, lon: -83.0, distTraveled: 0.111 },
      { lat: 40.002, lon: -83.0, distTraveled: 0.05 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(cumM[2]).toBeGreaterThan(220);
    expect(isMonotonic(cumM)).toBe(true);
  });

  it("falls back to haversine when a point has no shape_dist_traveled", () => {
    const points = [
      { lat: 40.0, lon: -83.0, distTraveled: 0 },
      { lat: 40.001, lon: -83.0, distTraveled: null },
      { lat: 40.002, lon: -83.0, distTraveled: 0.222 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(cumM[0]).toBe(0);
    expect(isMonotonic(cumM)).toBe(true);
    expect(cumM[2]).toBeGreaterThan(220);
  });

  it("clamps duplicate shape_dist_traveled values to non-decreasing output", () => {
    const points = [
      { lat: 40.0, lon: -83.0, distTraveled: 0 },
      { lat: 40.001, lon: -83.0, distTraveled: 0.111 },
      { lat: 40.001, lon: -83.0, distTraveled: 0.111 },
      { lat: 40.002, lon: -83.0, distTraveled: 0.222 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(isMonotonic(cumM)).toBe(true);
    expect(cumM[2]).toBe(cumM[1]);
  });

  it("falls back to haversine when shape_dist_traveled units are implausible", () => {
    const points = [
      { lat: 40.0, lon: -83.0, distTraveled: 0 },
      { lat: 40.001, lon: -83.0, distTraveled: 5 },
      { lat: 40.002, lon: -83.0, distTraveled: 10 },
    ];
    const cumM = buildCumulativeDistances(points);
    expect(cumM[2]).toBeGreaterThan(220);
    expect(isMonotonic(cumM)).toBe(true);
  });
});
