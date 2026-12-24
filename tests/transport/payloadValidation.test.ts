import { describe, expect, it } from "vitest";
import { decodeRestPayload, decodeWsPayload } from "../../client/src/transport/payloadValidation";

const v2Snapshot = {
  v: 2,
  feedTime: 1798086409,
  serverTime: 1798086422000,
  staticVersion: "2026-SEP-07",
  vehicles: [],
};

const v1Payload = {
  vehicles: [
    {
      vehicleId: "11413",
      tripId: "1071486",
      routeId: "023",
      latitude: 40.06,
      longitude: -82.9,
      timestamp: 1798086364,
      currentStatus: "IN_TRANSIT_TO",
    },
  ],
  lastUpdated: 1798086409000,
};

describe("payload validation", () => {
  it("accepts contract-valid v2 payloads and reports server time for skew", () => {
    const decoded = decodeRestPayload(v2Snapshot, 1);
    expect(decoded?.snapshot.feedTime).toBe(1798086409);
    expect(decoded?.serverTimeMs).toBe(1798086422000);
  });

  it("falls back to the v1 adapter only for non-v2 payloads", () => {
    const decoded = decodeRestPayload(v1Payload, 1798086422967);
    expect(decoded?.snapshot.feedTime).toBe(1798086409);
    expect(decoded?.serverTimeMs).toBeNull();
  });

  it("rejects payloads claiming v2 with invalid fields instead of adapting them", () => {
    expect(decodeRestPayload({ ...v2Snapshot, feedTime: "nope" }, 1)).toBeNull();
    expect(decodeRestPayload({ ...v2Snapshot, vehicles: [{ id: "x" }] }, 1)).toBeNull();
    expect(decodeRestPayload(null, 1)).toBeNull();
  });

  it("validates WS frames and ignores heartbeats", () => {
    expect(decodeWsPayload({ type: "heartbeat", timestamp: 1 }, 1)).toBeNull();
    const frame = {
      type: "vehicle_update",
      timestamp: 1798086409000,
      vehicles: v1Payload.vehicles,
    };
    expect(decodeWsPayload(frame, 1)?.snapshot.feedTime).toBe(1798086409);
    expect(decodeWsPayload({ type: "vehicle_update", vehicles: "nope" }, 1)).toBeNull();
  });

  it("decodes v2 snapshot frames while keeping v1 frames as fallback", () => {
    const v2Frame = { type: "snapshot", data: v2Snapshot };
    const decoded = decodeWsPayload(v2Frame, 1);
    expect(decoded?.snapshot.feedTime).toBe(1798086409);
    expect(decoded?.serverTimeMs).toBe(1798086422000);
    expect(decodeWsPayload({ type: "snapshot", data: { ...v2Snapshot, v: 3 } }, 1)).toBeNull();

    const v1Frame = {
      type: "vehicle_update",
      timestamp: 1798086409000,
      vehicles: v1Payload.vehicles,
    };
    expect(decodeWsPayload(v1Frame, 1)?.snapshot.vehicles).toHaveLength(1);
  });
});
