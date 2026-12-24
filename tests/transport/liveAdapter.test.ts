import { describe, expect, it } from "vitest";
import { vehiclesSnapshotV2Schema } from "../../shared/contract";
import { adaptV1Response, adaptWsMessage } from "../../client/src/transport/liveAdapter";

const payload = {
  vehicles: [
    {
      vehicleId: "11413",
      tripId: "1071486",
      routeId: "023",
      latitude: 40.06093978881836,
      longitude: -82.90907287597656,
      bearing: 95,
      speed: 0,
      timestamp: 1798086364,
      label: "1413",
      currentStopSequence: 454,
      stopId: "6405",
      currentStatus: "IN_TRANSIT_TO",
    },
    {
      vehicleId: "11414",
      tripId: "",
      routeId: "001",
      latitude: 39.95,
      longitude: -83.0,
      bearing: 0,
      speed: 0,
      timestamp: 0,
      label: "",
      currentStopSequence: 0,
      stopId: "",
      currentStatus: "",
    },
  ],
  lastUpdated: 1798086409000,
  count: 2,
};

describe("v1 to v2 adapter", () => {
  it("produces a contract-valid snapshot with rounded coordinates", () => {
    const snapshot = adaptV1Response(payload, 1798086422967);
    expect(vehiclesSnapshotV2Schema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.feedTime).toBe(1798086409);
    expect(snapshot.serverTime).toBe(1798086422967);
    expect(snapshot.vehicles[0].lat).toBe(40.06094);
    expect(snapshot.vehicles[0].lon).toBe(-82.90907);
    expect(snapshot.vehicles[0].shapeId).toBeNull();
    expect(snapshot.vehicles[0].directionId).toBeNull();
  });

  it("omits absent status and normalizes empty strings to null", () => {
    const snapshot = adaptV1Response(payload, 1);
    expect(snapshot.vehicles[0].status).toBe("IN_TRANSIT_TO");
    expect(snapshot.vehicles[1].status).toBeUndefined();
    expect(snapshot.vehicles[1].tripId).toBeNull();
    expect(snapshot.vehicles[1].stopId).toBeNull();
  });

  it("rejects malformed v1 payloads", () => {
    expect(() => adaptV1Response({ vehicles: "nope" }, 1)).toThrow();
    expect(() =>
      adaptV1Response({ vehicles: [{ ...payload.vehicles[0], latitude: 100 }] }, 1)
    ).toThrow();
  });

  it("adapts ws frames and ignores non-update messages", () => {
    const frame = adaptWsMessage(
      { type: "vehicle_update", timestamp: 1798086409000, vehicles: payload.vehicles },
      1798086422967
    );
    expect(frame?.feedTime).toBe(1798086409);
    expect(vehiclesSnapshotV2Schema.safeParse(frame).success).toBe(true);
    expect(adaptWsMessage({ type: "heartbeat" }, 1)).toBeNull();
  });
});
