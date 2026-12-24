import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readFeedTime } from "../../../server/cache/feedCache";
import { decodeTripFeed, decodeVehicleFeed } from "../../../server/gtfs-realtime-decoders";
import { parseServedStopIds, parseStopTimeRows } from "../../../server/static/stop-serving";
import { buildStopEtas, buildStopServingIndex } from "../../../server/v2/eta";
import { buildVehiclesSnapshot } from "../../../server/v2/snapshot";
import { buildTripUpdatesFeed } from "../../../server/v2/trip-updates";
import {
  vehiclesSnapshotListV2Schema,
  type ShapeBundleV2,
  type TripMapV2,
  type VehicleFixV2,
} from "../../../shared/contract";
import committedSnapshots from "../../../client/src/fixtures/vehicles-snapshots.v2.json";
import rawShapes from "../../../client/src/fixtures/shapes.v2.json";
import rawTrips from "../../../client/src/fixtures/trips.v2.json";

const fixturesDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures");
const feedsDir = path.join(fixturesDir, "vehicle-feeds");
const tripIndex = rawTrips as unknown as TripMapV2;
const shapes = rawShapes as unknown as ShapeBundleV2;
const STATIC_VERSION = "2026-SEP-07-BB_20260924";

const feedFiles = fs.readdirSync(feedsDir).filter((name) => name.endsWith(".pb")).sort();

function parseCaptureName(name: string): { serverTime: number; feedTime: number } {
  const [serverTime, feedTime] = name.replace(/\.pb$/, "").split("-").map(Number);
  return { serverTime, feedTime };
}

function replayFeed(name: string) {
  const capture = parseCaptureName(name);
  const decoded = decodeVehicleFeed(fs.readFileSync(path.join(feedsDir, name)));
  const feedTime = readFeedTime(decoded.header as { timestamp?: unknown });
  expect(feedTime).toBe(capture.feedTime);
  const snapshot = buildVehiclesSnapshot(decoded.items, {
    feedTimeMs: feedTime * 1000,
    serverTime: capture.serverTime,
    staticVersion: STATIC_VERSION,
    tripIndex,
  });
  return snapshot;
}

const replayed = feedFiles.map(replayFeed);
const fixes = replayed.flatMap((snapshot) => snapshot.vehicles);
const tripUpdatesRaw = decodeTripFeed(fs.readFileSync(path.join(fixturesDir, "trip-updates-subset.pb")));
const tripUpdatesFeedTime = readFeedTime(tripUpdatesRaw.header as { timestamp?: unknown });
const tripUpdatesFeed = buildTripUpdatesFeed(tripUpdatesRaw.items, {
  feedTimeMs: tripUpdatesFeedTime * 1000,
  serverTime: tripUpdatesFeedTime * 1000,
  staticVersion: STATIC_VERSION,
  tripIndex,
});
const servedStopIdsByTrip = parseServedStopIds(
  fs.readFileSync(path.join(fixturesDir, "stop-times-overlap.csv"), "utf8"),
);

describe("vehicle feed fixture replays", () => {
  it("reproduces the committed snapshots payload byte-for-byte", () => {
    expect(feedFiles).toHaveLength(21);
    const committed = vehiclesSnapshotListV2Schema.parse(committedSnapshots);
    expect(replayed).toHaveLength(committed.length);
    expect(replayed.map((s) => [s.feedTime, s.serverTime])).toEqual(
      committed.map((s) => [s.feedTime, s.serverTime]),
    );
    expect(replayed.map((s) => s.vehicles)).toEqual(committed.map((s) => s.vehicles));
    expect(replayed.every((s) => s.staticVersion === STATIC_VERSION)).toBe(true);
  });

  it("resolves every known tripId to a shape present in the static bundle", () => {
    const known = fixes.filter((fix) => fix.tripId !== null);
    expect(known.length).toBeGreaterThan(500);
    const unresolved = known.filter((fix) => !fix.shapeId || !shapes.shapes[fix.shapeId]);
    expect(unresolved).toEqual([]);
    for (const fix of known) {
      const trip = tripIndex[fix.tripId!];
      expect(trip).toBeDefined();
      expect(fix.routeId).toBe(trip.routeId);
      expect(fix.shapeId).toBe(trip.shapeId);
      expect(fix.directionId).toBe(trip.directionId);
    }
  });

  it("keeps honest nulls and 5-decimal coordinates across real captures", () => {
    expect(fixes.some((fix) => fix.speed === null)).toBe(true);
    expect(fixes.some((fix) => fix.bearing === null)).toBe(true);
    expect(fixes.every((fix) => fix.status === undefined)).toBe(true);
    for (const fix of fixes) {
      expect(fix.lat).toBe(Math.round(fix.lat * 1e5) / 1e5);
      expect(fix.lon).toBe(Math.round(fix.lon * 1e5) / 1e5);
    }
  });
});

const etasOptions = {
  nowSeconds: tripUpdatesFeedTime,
  feedTimeMs: tripUpdatesFeedTime * 1000,
  serverTime: tripUpdatesFeedTime * 1000,
  staticVersion: STATIC_VERSION,
  tripIndex,
};

function tripVehicles(): VehicleFixV2[] {
  return tripUpdatesFeed.tripUpdates.map((trip) => {
    const fix = fixes.find((candidate) => candidate.tripId === trip.tripId);
    if (fix) return fix;
    const entry = tripIndex[trip.tripId];
    return {
      id: `bus-${trip.tripId}`,
      routeId: trip.routeId,
      tripId: trip.tripId,
      shapeId: entry.shapeId,
      directionId: entry.directionId,
      lat: 40.08769,
      lon: -83.09207,
      bearing: null,
      speed: null,
      timestamp: 0,
      stopId: null,
      stopSequence: null,
    };
  });
}

describe("trip update fixture with static stop serving", () => {
  it("retains predicted arrival times and ignores empty ones", () => {
    const updates = tripUpdatesFeed.tripUpdates;
    expect(tripUpdatesFeed.feedTime).toBe(tripUpdatesFeedTime);
    expect(updates).toHaveLength(24);
    expect(updates.every((trip) => tripIndex[trip.tripId] !== undefined)).toBe(true);
    const withArrival = updates.flatMap((trip) =>
      trip.stopTimeUpdates.filter((stu) => stu.arrivalTime !== null),
    );
    expect(withArrival.length).toBeGreaterThan(1500);
  });

  it("matches stop_times rows to the same 24 trips", () => {
    const rows = parseStopTimeRows(
      fs.readFileSync(path.join(fixturesDir, "stop-times-overlap.csv"), "utf8"),
    );
    expect(rows).toHaveLength(1603);
    expect(Object.keys(servedStopIdsByTrip).sort()).toEqual(
      tripUpdatesFeed.tripUpdates.map((trip) => trip.tripId).sort(),
    );
  });

  it("lists ETAs only for trips that serve the stop", () => {
    const index = buildStopServingIndex(tripUpdatesFeed.tripUpdates, servedStopIdsByTrip);
    const hignats = buildStopEtas(tripVehicles(), index, { ...etasOptions, stopId: "HIGLONN2" });
    expect(hignats.etas.map((eta) => eta.tripId)).toEqual([
      "1070018",
      "1068319",
      "1067019",
      "1070019",
      "1070020",
      "1068320",
      "1067020",
      "1070092",
      "1068321",
    ]);
    expect(hignats.etas.every((eta) => eta.predictedArrivalTime > 0)).toBe(true);
    expect(hignats.etas.every((eta) => servedStopIdsByTrip[eta.tripId].includes("HIGLONN2"))).toBe(
      true,
    );
    const natconw = buildStopEtas(tripVehicles(), index, { ...etasOptions, stopId: "NATCONW" });
    expect(natconw.etas).toEqual([]);
  });
});
