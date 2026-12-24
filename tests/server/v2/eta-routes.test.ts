import { describe, expect, it } from "vitest";
import type { RawTripUpdate } from "../../../server/gtfs-realtime-types";
import { raw, serve, stu } from "./helpers";

const expectedEta = {
  routeId: "001",
  tripId: "T1",
  shapeId: "S1",
  directionId: 0,
  stopSequence: 9,
  predictedArrivalTime: 1798173600,
  predictedDepartureTime: null,
  etaMinutes: Math.ceil((1798173600 - 1798105104) / 60),
  lat: 40.08769,
  lon: -83.09207,
};

describe("GET /api/v2/eta", () => {
  it("uses predicted arrival and only lists buses serving the stop", async () => {
    const { server, url } = await serve({
      vehicles: [
        raw({ vehicleId: "busT1", tripId: "T1" }),
        raw({ vehicleId: "busT2", tripId: "T2", routeId: "002" }),
        raw({ vehicleId: "busT3", tripId: "T3", routeId: "001" }),
        raw({ vehicleId: "noTrip", tripId: null, routeId: "001" }),
      ],
      served: { T1: ["STOP_A", "STOP_B"], T2: ["STOP_A"], T3: ["STOP_C"] },
    });
    const response = await fetch(`${url}/api/v2/eta?stopId=STOP_B`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.stopId).toBe("STOP_B");
    expect(body.etas.map((eta: any) => eta.vehicleId)).toEqual(["busT1"]);
    expect(body.etas[0]).toMatchObject(expectedEta);
    server.close();
  });

  it("drops trips the static feed says do not serve the stop", async () => {
    const { server, url } = await serve({
      vehicles: [
        raw({ vehicleId: "busT1", tripId: "T1" }),
        raw({ vehicleId: "busT2", tripId: "T2", routeId: "002" }),
      ],
      served: { T1: ["STOP_B"], T2: ["STOP_C"] },
    });
    const body = await (await fetch(`${url}/api/v2/eta?stopId=STOP_A`)).json();
    expect(body.etas).toEqual([]);
    server.close();
  });
});

describe("GET /api/v2/eta limits", () => {
  it("sorts by predicted arrival, caps at 10 and requires stopId", async () => {
    const vehicles = Array.from({ length: 12 }, (_, i) =>
      raw({ vehicleId: `bus${i}`, tripId: `T${i}`, routeId: "001" }),
    );
    const updates: RawTripUpdate[] = vehicles.map((vehicle, i) => ({
      tripId: vehicle.tripId,
      routeId: "001",
      stopTimeUpdates: [
        stu({ stopId: "STOP_A", stopSequence: 2, arrivalTime: 1798173000 + i * 60, departureTime: null }),
      ],
    }));
    const { server, url } = await serve({ vehicles, updates });
    const body = await (await fetch(`${url}/api/v2/eta?stopId=STOP_A`)).json();
    expect(body.etas).toHaveLength(10);
    expect(body.etas.map((eta: any) => eta.vehicleId)).toEqual(
      ["bus0", "bus1", "bus2", "bus3", "bus4", "bus5", "bus6", "bus7", "bus8", "bus9"],
    );
    const missing = await fetch(`${url}/api/v2/eta`);
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toMatch(/stopId/);
    server.close();
  });
});
