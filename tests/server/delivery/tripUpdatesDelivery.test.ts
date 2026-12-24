import { afterEach, describe, expect, it } from "vitest";
import { acceptTripUpdatesFeed, resetLiveState } from "../../../server/cache/liveState";
import { filterLegacyTripUpdates } from "../../../server/delivery/tripUpdatesTrim";
import { MAX_ROUTE_STOP_UPDATES } from "../../../server/limits";
import type { TripUpdate } from "../../../server/gtfs-realtime-types";
import { fixtureUpdates, request, serveV1 } from "./helpers";

function stop(time: number, id = "S1", sequence = 1) {
  return {
    stopId: id,
    stopSequence: sequence,
    arrivalDelay: 0,
    departureDelay: 0,
    arrivalTime: time,
    departureTime: time,
    scheduleRelationship: 0,
  };
}

afterEach(() => {
  resetLiveState();
});

describe("v1 /api/trip-updates filtering and trimming", () => {
  it("filters by route and keeps the payload well under 50 KB", async () => {
    acceptTripUpdatesFeed([], fixtureUpdates, 1798100929000);
    const { server, url } = await serveV1();
    const byRoute = await request(`${url}/api/trip-updates?routeId=010`);
    const body = JSON.parse(byRoute.body);
    expect(byRoute.status).toBe(200);
    expect(body.count).toBe(body.updates.length);
    expect(body.updates.length).toBeGreaterThan(0);
    expect(body.updates.every((u: TripUpdate) => u.routeId === "010")).toBe(true);
    expect(
      body.updates.every((u: TripUpdate) => u.stopTimeUpdates.length <= MAX_ROUTE_STOP_UPDATES),
    ).toBe(true);
    expect(Buffer.byteLength(byRoute.body)).toBeLessThan(50_000);
    server.close();
  });

  it("filters by trip via query and path without trimming stops", async () => {
    const updates = [
      { tripId: "T1", routeId: "001", stopTimeUpdates: [stop(100), stop(200, "S2", 2)] },
      { tripId: "T2", routeId: "002", stopTimeUpdates: [stop(300), stop(400, "S2", 2)] },
    ];
    acceptTripUpdatesFeed([], updates, 1798100929000);
    const { server, url } = await serveV1();
    const response = await request(`${url}/api/trip-updates?tripId=T1`);
    expect(JSON.parse(response.body)).toEqual({ updates: [updates[0]], count: 1 });
    const byPath = await request(`${url}/api/trip-updates/T2`);
    expect(JSON.parse(byPath.body)).toEqual({ update: updates[1] });
    const missing = await request(`${url}/api/trip-updates/NOPE`);
    expect(JSON.parse(missing.body)).toEqual({ update: null });
    server.close();
  });

  it("leaves unfiltered responses intact", async () => {
    acceptTripUpdatesFeed([], fixtureUpdates, 1798100929000);
    const { server, url } = await serveV1();
    const response = await request(`${url}/api/trip-updates`);
    const body = JSON.parse(response.body);
    expect(body.count).toBe(fixtureUpdates.length);
    expect(body.updates).toEqual(fixtureUpdates);
    server.close();
  });

  it("sorts stops and caps route-filtered stop updates", () => {
    const updates = [
      { tripId: "T1", routeId: "010", stopTimeUpdates: [stop(200, "S2", 2), stop(100, "S1", 1)] },
    ];
    const filtered = filterLegacyTripUpdates(updates, { routeId: "010", tripId: null });
    expect(filtered[0].stopTimeUpdates.map((s) => s.stopSequence)).toEqual([1, 2]);
    expect(filtered).toHaveLength(1);
  });
});
