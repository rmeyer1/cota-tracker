import { describe, expect, it } from "vitest";
import { httpGet, raw, serve } from "./helpers";

const expectedVehicle = {
  id: "v1",
  routeId: "001",
  tripId: "T1",
  shapeId: "S1",
  directionId: 0,
  lat: 40.08769,
  lon: -83.09207,
  bearing: 181.1,
  speed: 8.05,
  timestamp: 1798105085,
};

describe("GET /api/v2/vehicles", () => {
  it("serves a contract-valid snapshot with ETag and revalidation", async () => {
    const { server, port } = await serve();
    const first = await httpGet(port, "/api/v2/vehicles");
    expect(first.status).toBe(200);
    expect(first.headers["content-type"]).toContain("application/json");
    expect(first.headers["cache-control"]).toContain("s-maxage=15");
    expect(first.headers.etag).toBe('W/"2026-JAN-1798105099"');
    const body = JSON.parse(first.body);
    expect(body.v).toBe(2);
    expect(body.feedTime).toBe(1798105099);
    expect(body.staticVersion).toBe("2026-JAN");
    expect(body.vehicles[0]).toMatchObject(expectedVehicle);
    expect(body.vehicles[0].status).toBeUndefined();
    const cached = await httpGet(port, "/api/v2/vehicles", {
      "If-None-Match": String(first.headers.etag),
    });
    expect(cached.status).toBe(304);
    expect(cached.body).toBe("");
    server.close();
  });

  it("emits honest nulls for absent feed fields across many vehicles", async () => {
    const { server, url } = await serve({
      vehicles: [
        raw({ vehicleId: "a", tripId: "NOPE", speed: null, bearing: null }),
        raw({ vehicleId: "b", tripId: null, routeId: null, currentStatus: "STOPPED_AT" }),
      ],
    });
    const response = await fetch(`${url}/api/v2/vehicles`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.vehicles).toHaveLength(1);
    expect(body.vehicles[0].shapeId).toBeNull();
    expect(body.vehicles[0].speed).toBeNull();
    expect(body.vehicles[0].bearing).toBeNull();
    expect(body.vehicles[0].status).toBeUndefined();
    server.close();
  });
});

describe("GET /api/v2/trip-updates", () => {
  it("exposes predicted arrival times and filters by route or trip", async () => {
    const { server, url } = await serve();
    const response = await fetch(`${url}/api/v2/trip-updates`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("etag")).toBe('W/"delays-2026-JAN-1798100929"');
    expect(body.feedTime).toBe(1798100929);
    expect(body.tripUpdates).toHaveLength(2);
    const t1 = body.tripUpdates.find((trip: any) => trip.tripId === "T1");
    expect(t1.stopTimeUpdates[0]).toEqual({
      stopId: "STOP_A",
      stopSequence: 6,
      arrivalTime: 1798173240,
      departureTime: 1798173300,
      arrivalDelay: null,
      departureDelay: null,
      scheduleRelationship: 0,
    });
    const byRoute = await (await fetch(`${url}/api/v2/trip-updates?routeId=002`)).json();
    expect(byRoute.tripUpdates.map((trip: any) => trip.tripId)).toEqual(["T2"]);
    const byTrip = await (await fetch(`${url}/api/v2/trip-updates?tripId=T1`)).json();
    expect(byTrip.tripUpdates.map((trip: any) => trip.tripId)).toEqual(["T1"]);
    server.close();
  });
});


describe("v2 conditional GET and cache headers", () => {
  it("returns 304 for unchanged trip-updates and filtered feeds carry cache headers", async () => {
    const { server, url } = await serve();
    const first = await fetch(`${url}/api/v2/trip-updates?routeId=001`);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toContain("s-maxage=15");
    expect(first.headers.get("cache-control")).toContain("stale-while-revalidate=30");
    const etag = first.headers.get("etag");
    expect(etag).toBe('W/"delays-2026-JAN-1798100929-r001"');
    const cached = await fetch(`${url}/api/v2/trip-updates?routeId=001`, {
      headers: { "If-None-Match": String(etag) },
    });
    expect(cached.status).toBe(304);
    expect(await cached.text()).toBe("");
    const differentFilter = await fetch(`${url}/api/v2/trip-updates?routeId=002`, {
      headers: { "If-None-Match": String(etag) },
    });
    expect(differentFilter.status).toBe(200);
    server.close();
  });

  it("adds ETag and Cache-Control to /api/v2/eta", async () => {
    const { server, url } = await serve({
      served: { T1: ["STOP_A", "STOP_B"], T2: ["STOP_A"] },
    });
    const first = await fetch(`${url}/api/v2/eta?stopId=STOP_B`);
    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toContain("s-maxage=15");
    expect(first.headers.get("cache-control")).toContain("stale-while-revalidate=30");
    expect(first.headers.get("etag")).toBe('W/"eta-2026-JAN-1798105099-STOP_B"');
    const cached = await fetch(`${url}/api/v2/eta?stopId=STOP_B`, {
      headers: { "If-None-Match": String(first.headers.get("etag")) },
    });
    expect(cached.status).toBe(304);
    server.close();
  });
});
