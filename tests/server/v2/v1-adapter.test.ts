import { describe, expect, it } from "vitest";
import { toLegacyVehicle, toLegacyVehicles, toLegacyTripUpdate } from "../../../server/v1-adapter";
import { hasOwn, ownDirection, statusOrNull } from "../../../server/decoders/values";
import type { RawVehiclePosition, RawTripUpdate } from "../../../server/gtfs-realtime-types";

const emptyRawVehicle: RawVehiclePosition = {
  vehicleId: "v2",
  tripId: null,
  routeId: null,
  directionId: null,
  latitude: 40.1,
  longitude: -83.1,
  bearing: null,
  speed: null,
  timestamp: 0,
  label: "",
  currentStopSequence: null,
  stopId: null,
  currentStatus: null,
};

const presentRawVehicle: RawVehiclePosition = {
  vehicleId: "v3",
  tripId: "T3",
  routeId: "003",
  directionId: 1,
  latitude: 39.9,
  longitude: -82.9,
  bearing: 250,
  speed: 7.5,
  timestamp: 5,
  label: "l",
  currentStopSequence: 4,
  stopId: "S4",
  currentStatus: "STOPPED_AT",
};

const rawTripUpdate: RawTripUpdate = {
  tripId: "T1",
  routeId: "001",
  stopTimeUpdates: [
    {
      stopId: "S1",
      stopSequence: 3,
      arrivalDelay: 30,
      departureDelay: null,
      arrivalTime: 1798173240,
      departureTime: null,
      scheduleRelationship: 0,
    },
    {
      stopId: null,
      stopSequence: null,
      arrivalDelay: null,
      departureDelay: null,
      arrivalTime: null,
      departureTime: null,
      scheduleRelationship: null,
    },
  ],
};

describe("v1 adapter preserves legacy defaults", () => {
  it("restores zeros and IN_TRANSIT_TO while leaving present values alone", () => {
    expect(toLegacyVehicle(emptyRawVehicle)).toEqual({
      vehicleId: "v2",
      tripId: "",
      routeId: "",
      latitude: 40.1,
      longitude: -83.1,
      bearing: 0,
      speed: 0,
      timestamp: 0,
      label: "",
      currentStopSequence: 0,
      stopId: "",
      currentStatus: "IN_TRANSIT_TO",
    });
    const present = toLegacyVehicles([presentRawVehicle])[0];
    expect(present).toMatchObject({ bearing: 250, speed: 7.5, currentStatus: "STOPPED_AT" });
  });

  it("converts raw trip updates to the legacy delay-only shape", () => {
    const legacy = toLegacyTripUpdate(rawTripUpdate);
    expect(legacy).toEqual({
      tripId: "T1",
      routeId: "001",
      stopTimeUpdates: [
        { stopId: "S1", stopSequence: 3, arrivalDelay: 30, departureDelay: 0 },
        { stopId: "", stopSequence: 0, arrivalDelay: 0, departureDelay: 0 },
      ],
    });
    expect(Object.keys(legacy.stopTimeUpdates[0])).toEqual([
      "stopId",
      "stopSequence",
      "arrivalDelay",
      "departureDelay",
    ]);
  });
});

describe("decoder value helpers", () => {
  it("handles absent keys, null defaults and map lookups", () => {
    expect(hasOwn({ a: 1 }, "a")).toBe(true);
    expect(hasOwn({}, "a")).toBe(false);
    expect(hasOwn(null, "a")).toBe(false);
    expect(statusOrNull(0)).toBe("INCOMING_AT");
    expect(statusOrNull(1)).toBe("STOPPED_AT");
    expect(statusOrNull(2)).toBe("IN_TRANSIT_TO");
    expect(statusOrNull(9)).toBeNull();
    expect(statusOrNull("x")).toBeNull();
    expect(ownDirection({ directionId: 0 })).toBe(0);
    expect(ownDirection({ directionId: 2 })).toBeNull();
    expect(ownDirection({})).toBeNull();
  });
});
