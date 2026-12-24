import { afterEach, describe, expect, it, vi } from "vitest";
import { getFeedMessageType } from "../../server/gtfs-realtime-proto";

function encodeFeed(timestamp: number, vehicleId: string): Uint8Array {
  const message = getFeedMessageType().fromObject({
    header: { gtfsRealtimeVersion: "2.0", timestamp },
    entity: [
      {
        id: vehicleId,
        vehicle: {
          trip: { tripId: "t1", routeId: "023" },
          vehicle: { id: vehicleId, label: vehicleId },
          position: { latitude: 40.0, longitude: -83.0, bearing: 90, speed: 5 },
          timestamp: timestamp - 5,
          currentStopSequence: 10,
          stopId: "s1",
          currentStatus: 2,
        },
      },
    ],
  });
  return getFeedMessageType().encode(message).finish();
}

function feedResponse(timestamp: number, vehicleId: string, etag: string): Response {
  const body = encodeFeed(timestamp, vehicleId);
  return new Response(body.slice(), {
    status: 200,
    headers: { etag, "content-type": "application/x-protobuf" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("gtfs-realtime feed integration", () => {
  it("propagates the upstream header timestamp and skips duplicates, rebroadcasting only newer feeds", async () => {
    const replies = [
      feedResponse(1798086409, "v1", '"e1"'),
      feedResponse(1798086409, "v1-dup", '"e1"'),
      feedResponse(1798086439, "v2", '"e2"'),
    ];
    const requestHeaders: Array<Record<string, string>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        requestHeaders.push((init?.headers ?? {}) as Record<string, string>);
        return replies.shift()!;
      }),
    );

    const rt = await import("../../server/gtfs-realtime");
    await rt.fetchVehiclePositions();
    expect(rt.getLastFetchTime()).toBe(1798086409 * 1000);
    expect(rt.getCachedVehicles().map((v) => v.vehicleId)).toEqual(["v1"]);

    await rt.fetchVehiclePositions();
    expect(rt.getLastFetchTime()).toBe(1798086409 * 1000);
    expect(rt.getCachedVehicles().map((v) => v.vehicleId)).toEqual(["v1"]);

    await rt.fetchVehiclePositions();
    expect(rt.getLastFetchTime()).toBe(1798086439 * 1000);
    expect(rt.getCachedVehicles().map((v) => v.vehicleId)).toEqual(["v2"]);

    expect(requestHeaders[0]).toEqual({});
    expect(requestHeaders[1]).toEqual({ "If-None-Match": '"e1"' });
    expect(requestHeaders[2]).toEqual({ "If-None-Match": '"e1"' });
    expect(rt.getVehicleSnapshot()).toEqual({
      vehicles: rt.getCachedVehicles(),
      timestamp: 1798086439 * 1000,
    });
  });

  it("skips updating the snapshot when upstream answers 304 Not Modified", async () => {
    const replies = [
      feedResponse(1798086409, "v1", '"e1"'),
      new Response(null, { status: 304, headers: { etag: '"e1"' } }),
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => replies.shift()!),
    );

    const rt = await import("../../server/gtfs-realtime");
    await rt.fetchVehiclePositions();
    const afterFirst = rt.getLastFetchTime();
    await rt.fetchVehiclePositions();

    expect(rt.getLastFetchTime()).toBe(afterFirst);
    expect(rt.getCachedVehicles().map((v) => v.vehicleId)).toEqual(["v1"]);
  });
});
