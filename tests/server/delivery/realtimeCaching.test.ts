import { afterEach, describe, expect, it } from "vitest";
import {
  acceptAlertsFeed,
  acceptTripUpdatesFeed,
  acceptVehicleFeed,
  resetLiveState,
} from "../../../server/cache/liveState";
import { toLegacyVehicles } from "../../../server/v1-adapter";
import { fixtureUpdates, request, serveV1 } from "./helpers";

const legacyVehicles = toLegacyVehicles([
  {
    vehicleId: "v1",
    tripId: "T1",
    routeId: "001",
    directionId: 0,
    latitude: 40.0,
    longitude: -83.0,
    bearing: 10,
    speed: 5,
    timestamp: 100,
    label: "1",
    currentStopSequence: 2,
    stopId: "S1",
    currentStatus: "IN_TRANSIT_TO",
  },
]);

afterEach(() => {
  resetLiveState();
});

describe("v1 snapshot caching", () => {
  it("returns ETag + Cache-Control and answers matching If-None-Match with 304", async () => {
    acceptVehicleFeed([], legacyVehicles, 1798105099000);
    acceptAlertsFeed([]);
    acceptTripUpdatesFeed([], fixtureUpdates, 1798100929000);
    const { server, url } = await serveV1();

    const first = await request(`${url}/api/vehicles`);
    expect(first.status).toBe(200);
    expect(first.headers["cache-control"]).toContain("s-maxage=15");
    expect(first.headers["cache-control"]).toContain("stale-while-revalidate=30");
    expect(first.headers.etag).toBeTruthy();
    expect(JSON.parse(first.body)).toEqual({
      vehicles: legacyVehicles,
      lastUpdated: 1798105099000,
      count: 1,
    });

    const cached = await request(`${url}/api/vehicles`, {
      "If-None-Match": String(first.headers.etag),
    });
    expect(cached.status).toBe(304);
    expect(cached.body).toBe("");
    expect(cached.headers["cache-control"]).toContain("s-maxage=15");
    server.close();
  });

  it("serves fresh content when the snapshot changes under a held ETag", async () => {
    acceptTripUpdatesFeed([], fixtureUpdates, 1798100929000);
    const { server, url } = await serveV1();
    const first = await request(`${url}/api/trip-updates?tripId=1070020`);
    const etag = String(first.headers.etag);
    const changed = fixtureUpdates.map((u) => ({ ...u, routeId: "999" }));
    acceptTripUpdatesFeed([], changed, 1798100930000);
    const next = await request(`${url}/api/trip-updates?tripId=1070020`, {
      "If-None-Match": etag,
    });
    expect(next.status).toBe(200);
    expect(next.headers.etag).not.toBe(etag);
    expect(JSON.parse(next.body).updates[0].routeId).toBe("999");
    server.close();
  });
});
