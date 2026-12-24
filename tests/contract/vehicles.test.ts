import { describe, expect, it } from "vitest";
import {
  CONTRACT_VERSION,
  vehicleFixV2Schema,
  vehiclesSnapshotV2Schema,
} from "../../shared/contract";

const validFix = {
  id: "11413",
  routeId: "023",
  tripId: "1071486",
  shapeId: "57423",
  directionId: 0,
  lat: 40.06094,
  lon: -82.90907,
  bearing: null,
  speed: 4.2,
  timestamp: 1798086396,
  stopId: "6405",
  stopSequence: 454,
};

const validSnapshot = {
  v: 2,
  feedTime: 1798086409,
  serverTime: 1798086422967,
  staticVersion: "2026-SEP-07-BB_20260924",
  vehicles: [validFix],
};

describe("v2 vehicle contract", () => {
  it("exposes version constant", () => {
    expect(CONTRACT_VERSION).toBe(2);
  });

  it("accepts honest nulls and omitted optional status", () => {
    const fix = vehicleFixV2Schema.parse(validFix);
    expect(fix.bearing).toBeNull();
    expect(fix.status).toBeUndefined();
    const withStatus = vehicleFixV2Schema.parse({ ...validFix, status: "STOPPED_AT" });
    expect(withStatus.status).toBe("STOPPED_AT");
  });

  it("rejects malformed snapshot and fix payloads", () => {
    const cases = [
      { ...validSnapshot, v: 1 },
      { ...validSnapshot, feedTime: "1798086409" },
      { ...validSnapshot, staticVersion: "" },
      { ...validSnapshot, vehicles: [{ ...validFix, lat: 91 }] },
      { ...validSnapshot, vehicles: [{ ...validFix, lon: -181 }] },
      { ...validSnapshot, vehicles: [{ ...validFix, bearing: 400 }] },
      { ...validSnapshot, vehicles: [{ ...validFix, speed: -1 }] },
      { ...validSnapshot, vehicles: [{ ...validFix, directionId: 2 }] },
      { ...validSnapshot, vehicles: [{ ...validFix, status: "UNKNOWN" }] },
      { ...validSnapshot, vehicles: [{ ...validFix, stopSequence: 1.5 }] },
      { ...validSnapshot, vehicles: [{ ...validFix, extra: true }] },
    ];
    for (const payload of cases) {
      expect(vehiclesSnapshotV2Schema.safeParse(payload).success).toBe(false);
    }
  });

  it("rejects a snapshot missing required fields", () => {
    const { vehicles: _vehicles, ...withoutVehicles } = validSnapshot;
    expect(vehiclesSnapshotV2Schema.safeParse(withoutVehicles).success).toBe(false);
    const { id: _id, ...fixWithoutId } = validFix;
    expect(vehicleFixV2Schema.safeParse(fixWithoutId).success).toBe(false);
  });
});
