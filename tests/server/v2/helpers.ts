import express from "express";
import http from "node:http";
import type { Server } from "node:http";
import type { TripMapV2 } from "../../../shared/contract";
import type { RawTripUpdate, RawVehiclePosition } from "../../../server/gtfs-realtime-types";
import { createStaticBundleStore } from "../../../server/static/store";
import { createV2Source } from "../../../server/v2/source";
import { registerRealtimeV2Routes } from "../../../server/v2/delivery";

export const tripIndex: TripMapV2 = {
  T1: { routeId: "001", shapeId: "S1", directionId: 0, headsign: "Downtown" },
  T2: { routeId: "002", shapeId: "S2", directionId: 1, headsign: "East" },
  T3: { routeId: "001", shapeId: "S3", directionId: 1, headsign: "North" },
};

export function raw(overrides: Partial<RawVehiclePosition> = {}): RawVehiclePosition {
  return {
    vehicleId: "v1",
    tripId: "T1",
    routeId: "001",
    directionId: null,
    latitude: 40.08768844604,
    longitude: -83.0920715332,
    bearing: 181.08,
    speed: 8.0467,
    timestamp: 1798105085,
    label: "",
    currentStopSequence: 6,
    stopId: "STOP_A",
    currentStatus: null,
    ...overrides,
  };
}

export function stu(overrides: Record<string, unknown> = {}) {
  return {
    stopId: "STOP_A",
    stopSequence: 6,
    arrivalDelay: null,
    departureDelay: null,
    arrivalTime: 1798173240,
    departureTime: 1798173300,
    scheduleRelationship: 0,
    ...overrides,
  };
}

export const tripUpdates: RawTripUpdate[] = [
  {
    tripId: "T1",
    routeId: "001",
    stopTimeUpdates: [
      stu(),
      stu({
        stopId: "STOP_B",
        stopSequence: 9,
        arrivalTime: 1798173600,
        departureTime: null,
        scheduleRelationship: null,
      }),
    ],
  },
  {
    tripId: "T2",
    routeId: "002",
    stopTimeUpdates: [
      stu({
        stopSequence: 3,
        arrivalDelay: 40,
        arrivalTime: 1798171440,
        departureTime: 1798171500,
        scheduleRelationship: null,
      }),
      stu({
        stopId: "STOP_B",
        stopSequence: 4,
        arrivalTime: 1798171600,
        departureTime: 1798171660,
        scheduleRelationship: 1,
      }),
    ],
  },
];

function makeStore(servedStopIdsByTrip?: Record<string, string[]>) {
  const store = createStaticBundleStore();
  store.set({
    staticVersion: "2026-JAN",
    shapes: { v: 2, staticVersion: "2026-JAN", shapes: {}, routeShapes: {} },
    trips: { v: 2, staticVersion: "2026-JAN", trips: tripIndex },
    routesCatalog: {},
    stopsIndex: {},
    servedStopIdsByTrip,
  });
  return store;
}

export interface ServeOptions {
  vehicles?: RawVehiclePosition[];
  updates?: RawTripUpdate[];
  served?: Record<string, string[]>;
}

export async function serve(options: ServeOptions = {}) {
  const source = createV2Source({
    store: makeStore(options.served),
    rawVehicles: () => options.vehicles ?? [raw()],
    rawTripUpdates: () => options.updates ?? tripUpdates,
    lastVehicleFetchTime: () => 1798105099000,
    lastTripUpdatesFetchTime: () => 1798100929000,
    now: () => 1798105104943,
  });
  const app = express();
  registerRealtimeV2Routes(app, { source });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { server, port, url: `http://127.0.0.1:${port}` };
}

export function httpGet(
  port: number,
  path: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method: "GET", headers },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}
