import { describe, expect, it } from "vitest";
import type { TripMapV2 } from "../../../shared/contract";
import type { RawVehiclePosition } from "../../../server/gtfs-realtime-types";
import { buildVehicleFix, buildVehiclesSnapshot, round5 } from "../../../server/v2/snapshot";

const tripIndex: TripMapV2 = {
  T1: { routeId: "001", shapeId: "S1", directionId: 0, headsign: "Downtown" },
  T2: { routeId: "002", shapeId: "S2", directionId: 1, headsign: "East" },
  T3: { routeId: "003", shapeId: null, directionId: null, headsign: null },
};

function raw(overrides: Partial<RawVehiclePosition> = {}): RawVehiclePosition {
  return {
    vehicleId: "11316",
    tripId: "T1",
    routeId: "001",
    directionId: null,
    latitude: 40.08768844604,
    longitude: -83.0920715332,
    bearing: 181.08,
    speed: 8.0467,
    timestamp: 1798105085,
    label: "1316",
    currentStopSequence: 16,
    stopId: "4030",
    currentStatus: null,
    ...overrides,
  };
}

describe("buildVehicleFix fields", () => {
  it("joins tripId to shapeId and directionId from the trip index", () => {
    const fix = buildVehicleFix(raw(), tripIndex)!;
    expect(fix.shapeId).toBe("S1");
    expect(fix.directionId).toBe(0);
    expect(fix.routeId).toBe("001");
  });

  it("returns nulls for absent speed/bearing and omits absent status", () => {
    const fix = buildVehicleFix(raw({ speed: null, bearing: null }), tripIndex)!;
    expect(fix.speed).toBeNull();
    expect(fix.bearing).toBeNull();
    expect(fix.status).toBeUndefined();
    expect("status" in fix).toBe(false);
  });

  it("keeps zero speed/bearing and a present status", () => {
    const fix = buildVehicleFix(
      raw({ speed: 0, bearing: 0, currentStatus: "STOPPED_AT" }),
      tripIndex,
    )!;
    expect(fix.speed).toBe(0);
    expect(fix.bearing).toBe(0);
    expect(fix.status).toBe("STOPPED_AT");
  });

  it("rounds coordinates to 5 decimals and rejects missing route", () => {
    expect(round5(40.08768844604)).toBe(40.08769);
    const fix = buildVehicleFix(
      raw({ latitude: 40.123456789, longitude: -83.987654321 }),
      tripIndex,
    )!;
    expect(fix.lat).toBe(40.12346);
    expect(fix.lon).toBe(-83.98765);
    expect(buildVehicleFix(raw({ tripId: null, routeId: null }), tripIndex)).toBeNull();
  });

  it("hands off unknown trip ids with null shape and raw direction", () => {
    const fix = buildVehicleFix(raw({ tripId: "NOPE", directionId: 1 }), tripIndex)!;
    expect(fix.tripId).toBe("NOPE");
    expect(fix.shapeId).toBeNull();
    expect(fix.directionId).toBe(1);
    const noIndex = buildVehicleFix(raw({ tripId: "T1" }), null)!;
    expect(noIndex.shapeId).toBeNull();
    expect(noIndex.directionId).toBeNull();
  });

});

describe("buildVehicleFix fallbacks and bounds", () => {
  it("falls back to raw direction when the trip entry has none, and normalizes bounds", () => {
    const fix = buildVehicleFix(raw({ tripId: "T3", directionId: 1 }), tripIndex)!;
    expect(fix.shapeId).toBeNull();
    expect(fix.directionId).toBe(1);
    expect(buildVehicleFix(raw({ bearing: -5 }), tripIndex)!.bearing).toBeNull();
    expect(buildVehicleFix(raw({ bearing: 360.04 }), tripIndex)!.bearing).toBeNull();
    expect(buildVehicleFix(raw({ bearing: 90.44 }), tripIndex)!.bearing).toBe(90.4);
    expect(buildVehicleFix(raw({ speed: -1 }), tripIndex)!.speed).toBeNull();
    expect(buildVehicleFix(raw({ speed: 8.0467 }), tripIndex)!.speed).toBe(8.05);
  });
});

describe("buildVehiclesSnapshot", () => {
  it("emits a zod-valid snapshot with feedTime in seconds", () => {
    const snapshot = buildVehiclesSnapshot(
      [raw(), raw({ tripId: "T2", routeId: null, directionId: null })],
      { feedTimeMs: 1798105099000, serverTime: 1798105104943, staticVersion: "2026-JAN", tripIndex },
    );
    expect(snapshot.v).toBe(2);
    expect(snapshot.feedTime).toBe(1798105099);
    expect(snapshot.serverTime).toBe(1798105104943);
    expect(snapshot.vehicles).toHaveLength(2);
    expect(snapshot.vehicles[1].shapeId).toBe("S2");
    expect(snapshot.vehicles[1].directionId).toBe(1);
    expect(snapshot.vehicles[1].routeId).toBe("002");
  });

  it("resolves every fix whose trip exists in the index to a shape", () => {
    const items = [
      raw({ vehicleId: "a", tripId: "T1" }),
      raw({ vehicleId: "b", tripId: "T2" }),
      raw({ vehicleId: "c", tripId: "T3" }),
    ];
    const snapshot = buildVehiclesSnapshot(items, {
      feedTimeMs: 1000,
      serverTime: 2000,
      staticVersion: "v",
      tripIndex,
    });
    for (const fix of snapshot.vehicles) {
      if (fix.tripId && tripIndex[fix.tripId]?.shapeId) {
        expect(fix.shapeId).toBe(tripIndex[fix.tripId].shapeId);
      }
    }
    expect(snapshot.vehicles.map((fix) => fix.shapeId)).toEqual(["S1", "S2", null]);
  });
});
