import { afterEach, describe, expect, it } from "vitest";
import { acceptTripUpdatesFeed, resetLiveState } from "../../../server/cache/liveState";
import { filterLegacyTripUpdates } from "../../../server/delivery/tripUpdatesTrim";
import { MAX_ROUTE_STOP_UPDATES, MAX_ROUTE_TRIPS } from "../../../server/limits";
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
});

describe("route-filtered trip update caps", () => {
  function cappedUpdates(): TripUpdate[] {
    return Array.from({ length: MAX_ROUTE_TRIPS + 5 }, (_, i) => ({
      tripId: `T${String(i).padStart(3, "0")}`,
      routeId: "010",
      stopTimeUpdates: Array.from({ length: MAX_ROUTE_STOP_UPDATES + 3 }, (__, j) =>
        stop(200 + j, `S${MAX_ROUTE_STOP_UPDATES + 3 - j}`, MAX_ROUTE_STOP_UPDATES + 3 - j),
      ),
    }));
  }

  it("caps route-filtered trips and sorts and caps stops", () => {
    const updates = cappedUpdates();
    const filtered = filterLegacyTripUpdates(updates, { routeId: "010", tripId: null });
    expect(filtered.map((u) => u.tripId)).toEqual(
      updates.slice(0, MAX_ROUTE_TRIPS).map((u) => u.tripId),
    );
    expect(filtered[0].stopTimeUpdates.map((s) => s.stopSequence)).toEqual(
      Array.from({ length: MAX_ROUTE_STOP_UPDATES }, (_, i) => i + 1),
    );
  });

  it("keeps a trip filter untrimmed even when routeId is also present", () => {
    const updates = Array.from({ length: MAX_ROUTE_STOP_UPDATES + 4 }, (_, i) =>
      stop(100 + i, `S${i + 1}`, i + 1),
    );
    const all = [{ tripId: "T1", routeId: "010", stopTimeUpdates: updates }];
    const filtered = filterLegacyTripUpdates(all, { routeId: "010", tripId: "T1" });
    expect(filtered).toEqual(all);
  });
});
