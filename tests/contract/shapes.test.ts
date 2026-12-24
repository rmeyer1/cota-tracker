import { describe, expect, it } from "vitest";
import {
  shapeBundleV2Schema,
  tripMapV2Schema,
} from "../../shared/contract";

const validBundle = {
  v: 2 as const,
  staticVersion: "v1",
  shapes: {
    S1: { lon: [-83.0, -83.01], lat: [40.0, 40.01], cumM: [0, 100] },
  },
  routeShapes: {
    "001": [{ shapeId: "S1", directionId: 0 as const }],
  },
};

const validTrip = {
  routeId: "001",
  shapeId: "S1",
  directionId: 0 as const,
  headsign: "DOWNTOWN",
};

describe("v2 static contract", () => {
  it("accepts a valid shape bundle and trip map", () => {
    expect(shapeBundleV2Schema.safeParse(validBundle).success).toBe(true);
    expect(tripMapV2Schema.safeParse({ T1: validTrip }).success).toBe(true);
  });

  it("rejects malformed shape bundles", () => {
    const cases = [
      { ...validBundle, v: 3 },
      { ...validBundle, shapes: { S1: { lon: [-83.0], lat: [], cumM: [0] } } },
      { ...validBundle, shapes: { S1: { lon: [-83.0, -83.01], lat: [40, 40.01], cumM: [100, 50] } } },
      { ...validBundle, shapes: { S1: { lon: [-83.0], lat: [91], cumM: [0] } } },
      { ...validBundle, routeShapes: { "001": [{ shapeId: "MISSING", directionId: 0 }] } },
      { ...validBundle, routeShapes: { "001": [{ shapeId: "S1", directionId: 2 }] } },
    ];
    for (const payload of cases) {
      expect(shapeBundleV2Schema.safeParse(payload).success).toBe(false);
    }
  });

  it("rejects malformed trip entries", () => {
    expect(tripMapV2Schema.safeParse({ T1: { ...validTrip, directionId: null, shapeId: "" } }).success).toBe(false);
    expect(tripMapV2Schema.safeParse({ T1: { ...validTrip, headsign: 7 } }).success).toBe(false);
    expect(tripMapV2Schema.safeParse({ T1: { ...validTrip, extra: 1 } }).success).toBe(false);
  });
});
