import { describe, expect, it } from "vitest";
import { buildVehicleDetail, routeBadgeLabel } from "../../client/src/domain/vehicleDetail";
import type { VehicleFixV2, TripMapV2 } from "../../shared/contract";

const routes = [{ routeId: "003", routeShortName: "3", routeColor: "00205B" }];
const tripMap: TripMapV2 = {
  T1: { routeId: "003", shapeId: null, directionId: 0, headsign: "Easton" },
};
const stops = { S1: { stopName: "High & Broad" } };

function fix(overrides: Partial<VehicleFixV2> = {}): VehicleFixV2 {
  return {
    id: "bus-1",
    routeId: "003",
    tripId: "T1",
    shapeId: null,
    directionId: 0,
    lat: 39.96,
    lon: -83,
    bearing: 90,
    speed: null,
    timestamp: 1000,
    stopId: "S1",
    stopSequence: 4,
    ...overrides,
  };
}

describe("buildVehicleDetail", () => {
  it("hides absent status and speed instead of showing fabricated defaults", () => {
    const detail = buildVehicleDetail({
      fix: fix(),
      routes,
      tripMap,
      stops,
      referenceTimeMs: 1060000,
    });
    expect(detail).not.toBeNull();
    expect(detail!.status).toBeNull();
    expect(detail!.speedMph).toBeNull();
    expect(detail!.routeBadge).toBe("3");
    expect(detail!.headsign).toBe("Easton");
    expect(detail!.nextStop).toEqual({ stopId: "S1", stopName: "High & Broad" });
    expect(detail!.fixAge).toEqual({ seconds: 60, label: "1m ago" });
  });

  it("exposes status and speed only when the feed actually carries them", () => {
    const detail = buildVehicleDetail({
      fix: fix({ status: "STOPPED_AT", speed: 10 }),
      routes,
      tripMap,
      stops,
      referenceTimeMs: 1000000,
    });
    expect(detail!.status).toEqual({ code: "STOPPED_AT", label: "Stopped at" });
    expect(detail!.speedMph).toBeCloseTo(22.4, 1);
  });

  it("omits headsign and stop when trip or stop references are missing", () => {
    const detail = buildVehicleDetail({
      fix: fix({ tripId: "MISSING", stopId: null, timestamp: 0 }),
      routes,
      tripMap,
      stops,
      referenceTimeMs: 1000000,
    });
    expect(detail!.headsign).toBeNull();
    expect(detail!.nextStop).toBeNull();
    expect(detail!.fixAge).toBeNull();
  });

  it("returns null without a fix and falls back to stripped route ids", () => {
    expect(
      buildVehicleDetail({ fix: null, routes, tripMap, stops, referenceTimeMs: 0 })
    ).toBeNull();
    expect(routeBadgeLabel("010", routes)).toBe("10");
  });
});
