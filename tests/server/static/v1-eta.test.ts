import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import path from "node:path";
import type { Server } from "node:http";
import {
  acceptTripUpdatesFeed,
  acceptVehicleFeed,
  resetLiveState,
} from "../../../server/cache/liveState";
import { registerEtaRoutes } from "../../../server/delivery/etaRoutes";
import type { RawTripUpdate, RawVehiclePosition } from "../../../server/gtfs-realtime-types";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";
import { toLegacyTripUpdates, toLegacyVehicles } from "../../../server/v1-adapter";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;

const VEHICLE: RawVehiclePosition = {
  vehicleId: "v30",
  tripId: "1075659",
  routeId: "030",
  directionId: 0,
  latitude: 39.9604,
  longitude: -82.9993,
  bearing: 90,
  speed: 5,
  timestamp: 100,
  label: "30",
  currentStopSequence: 1,
  stopId: "STAHIGW",
  currentStatus: "IN_TRANSIT_TO",
};

const UPDATE: RawTripUpdate = {
  tripId: "1075659",
  routeId: "030",
  stopTimeUpdates: [
    {
      stopId: "STAHIGW",
      stopSequence: 1,
      arrivalDelay: 60,
      departureDelay: 60,
      arrivalTime: null,
      departureTime: null,
      scheduleRelationship: null,
    },
  ],
};

async function serve() {
  const store = createStaticBundleStore();
  store.set(snapshot);
  const app = express();
  registerEtaRoutes(app, { store });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { server, url: `http://127.0.0.1:${port}` };
}

afterEach(() => {
  resetLiveState();
});

describe("v1 ETA resolved from the bundle catalog", () => {
  it("resolves stop ETA rows and nearby route names/colors from SEP-07", async () => {
    acceptVehicleFeed([VEHICLE], toLegacyVehicles([VEHICLE]), 1798105099000);
    acceptTripUpdatesFeed([UPDATE], toLegacyTripUpdates([UPDATE]), 1798105099000);
    const { server, url } = await serve();

    const stopResponse = await fetch(`${url}/api/eta?lat=39.960323&lon=-82.999338&stopId=STAHIGW`);
    const stopBody = await stopResponse.json();
    expect(stopResponse.status).toBe(200);
    expect(stopBody.stop).toEqual({
      stopId: "STAHIGW",
      stopName: "E STATE ST & S HIGH ST",
      stopLat: 39.960323,
      stopLon: -82.999338,
      stopCode: "6715",
    });
    expect(stopBody.etas).toHaveLength(1);
    expect(Object.keys(stopBody.etas[0])).toEqual([
      "vehicleId",
      "routeId",
      "tripId",
      "label",
      "distanceToStop",
      "etaMinutes",
      "delay",
      "bearing",
      "vehicleLat",
      "vehicleLon",
      "distUserToStop",
    ]);
    expect(stopBody.etas[0]).toMatchObject({
      vehicleId: "v30",
      routeId: "030",
      tripId: "1075659",
      delay: 60,
      bearing: 90,
      vehicleLat: 39.9604,
      vehicleLon: -82.9993,
    });
    expect(stopBody.etas[0].etaMinutes).toBeGreaterThanOrEqual(1);

    const nearbyResponse = await fetch(`${url}/api/eta?lat=39.960323&lon=-82.999338`);
    const nearbyBody = await nearbyResponse.json();
    expect(nearbyResponse.status).toBe(200);
    expect(nearbyBody.results).toHaveLength(5);
    expect(nearbyBody.results[0].stop.stopId).toBe("STAHIGW");
    expect(nearbyBody.results[0].vehicles[0]).toMatchObject({
      vehicleId: "v30",
      routeId: "030",
      routeName: "30",
      routeColor: "00205B",
      bearing: 90,
    });
    server.close();
  });
});
