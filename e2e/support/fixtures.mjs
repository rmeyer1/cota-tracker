import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FIXTURE_DIR = path.join(ROOT, "client", "src", "fixtures");

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8"));
}

export const routeList = readJson("routes.v2.json").routes;
export const shapeBundle = readJson("shapes.v2.json");
export const stopBundle = readJson("stops.v2.json");
export const tripMap = readJson("trips.v2.json");
export const fixtureSnapshots = readJson("vehicles-snapshots.v2.json");
export const tripBundle = {
  v: 2,
  staticVersion: shapeBundle.staticVersion,
  trips: tripMap,
};

export const alertsPayload = {
  alerts: [
    {
      id: "e2e-detour-1",
      headerText: "Route 1 detour downtown",
      descriptionText: "Buses detour via Broad St during construction.",
      effect: "DETOUR",
      routeIds: ["001"],
    },
  ],
  count: 1,
};

export const weatherPayload = {
  current: {
    temperature: 41,
    temperatureUnit: "F",
    shortForecast: "Mostly Cloudy",
    precipChance: 20,
    isDaytime: true,
  },
  alerts: [],
};

function liveVehicles(snapshot, secondsAgo) {
  const timestamp = Math.floor(Date.now() / 1000) - secondsAgo;
  const vehicles = snapshot.vehicles.map((vehicle) => ({
    ...vehicle,
    timestamp,
    stopSequence: vehicle.stopSequence,
  }));
  return vehicles;
}

/** Current-time snapshot derived from captured fixture vehicles for live-mode tests. */
export function buildLiveSnapshot({ ageSeconds = 5 } = {}) {
  const snapshot = fixtureSnapshots[0];
  const nowSeconds = Math.floor(Date.now() / 1000);
  return {
    v: 2,
    feedTime: nowSeconds - ageSeconds,
    serverTime: Date.now(),
    staticVersion: snapshot.staticVersion,
    vehicles: liveVehicles(snapshot, ageSeconds),
  };
}

const NEXT_STOPS = [
  { stopId: "220OLEN", stopSequence: 20 },
  { stopId: "2425BET", stopSequence: 21 },
  { stopId: "4450HAW", stopSequence: 22 },
  { stopId: "HIGRUSN", stopSequence: 23 },
  { stopId: "HIG2NDN", stopSequence: 24 },
  { stopId: "HIG5THN", stopSequence: 25 },
];

function tripUpdate(tripId, routeId, stopIds, baseEpoch) {
  return {
    tripId,
    routeId,
    stopTimeUpdates: stopIds.map((stopId, index) => ({
      stopId,
      stopSequence: NEXT_STOPS[index]?.stopSequence ?? 30 + index,
      arrivalTime: baseEpoch + (index + 1) * 120,
      departureTime: baseEpoch + (index + 1) * 120,
      arrivalDelay: 0,
      departureDelay: 0,
      scheduleRelationship: 2,
    })),
  };
}

export function buildTripUpdatesFeed(tripId) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const updates = [
    tripUpdate(
      "1066932",
      "001",
      NEXT_STOPS.map((stop) => stop.stopId),
      nowSeconds
    ),
    tripUpdate("1075660", "030", ["220OLEN"], nowSeconds),
  ];
  const filtered = tripId
    ? updates.filter((update) => update.tripId === tripId)
    : updates;
  return {
    v: 2,
    feedTime: nowSeconds,
    serverTime: nowSeconds,
    staticVersion: shapeBundle.staticVersion,
    tripUpdates: filtered,
  };
}

export function buildEtaResponse(stopId) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const stop = stopBundle.stops[stopId];
  return {
    v: 2,
    feedTime: nowSeconds,
    serverTime: nowSeconds,
    staticVersion: shapeBundle.staticVersion,
    stopId,
    etas: [
      {
        vehicleId: "11316",
        routeId: "001",
        tripId: "1066932",
        shapeId: "57601",
        directionId: 0,
        stopId,
        stopSequence: 20,
        predictedArrivalTime: nowSeconds + 180,
        predictedDepartureTime: nowSeconds + 190,
        arrivalDelay: 0,
        etaMinutes: 3,
        lat: stop?.lat ?? 39.9612,
        lon: stop?.lon ?? -82.9988,
      },
    ],
  };
}
