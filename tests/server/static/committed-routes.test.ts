import { describe, expect, it } from "vitest";
import path from "node:path";
import { buildStaticSnapshot, loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { buildStopsIndex, parseStopsIndex } from "../../../server/static/stops";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const stopsCsv = [
  "stop_id,stop_code,stop_name,stop_lat,stop_lon",
  "S1,101,Main St & High St,39.96,-83.0",
  "S2,102,Main St & 5th Ave,39.97,-83.01",
  "S3,103,Unused Stop,40.0,-82.9",
].join("\n");

function snapshotWithStops(stopTimes: string) {
  return buildStaticSnapshot({
    feedInfo: "feed_version\n2026-JAN\n",
    shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\n",
    trips: "route_id,service_id,trip_id,direction_id,shape_id\n001,S,T1,0,s1\n",
    routes: "route_id,route_short_name,route_long_name,route_type\n001,1,First,3\n",
    stopTimes,
    stops: stopsCsv,
  });
}

describe("snapshot full stops index", () => {
  it("indexes every stops.txt row with stopCode, including stops no trip serves", () => {
    const snapshot = snapshotWithStops("trip_id,stop_id,stop_sequence\nT1,S1,1\nT1,S2,2\n");
    expect(snapshot.stopsIndex).toEqual({
      S1: { stopId: "S1", stopName: "Main St & High St", stopLat: 39.96, stopLon: -83.0, stopCode: "101" },
      S2: { stopId: "S2", stopName: "Main St & 5th Ave", stopLat: 39.97, stopLon: -83.01, stopCode: "102" },
      S3: { stopId: "S3", stopName: "Unused Stop", stopLat: 40.0, stopLon: -82.9, stopCode: "103" },
    });
    expect(snapshot.stopsIndex.S3).toBeDefined();
    expect(snapshot.stops!.stops.S3).toBeUndefined();
  });

  it("maps empty stop_code to null and skips invalid coordinates", () => {
    const index = parseStopsIndex(
      "stop_id,stop_code,stop_name,stop_lat,stop_lon\nS1,,Main St,39.96,-83.0\nS2,102,Bad,abc,-83.0\n"
    );
    expect(Object.keys(index)).toEqual(["S1"]);
    expect(index.S1.stopCode).toBeNull();
  });

  it("builds an empty index without stops and keeps stopCode absent as null", () => {
    expect(buildStopsIndex([])).toEqual({});
    expect(
      buildStopsIndex([{ stopId: "S1", stopName: "Main", lat: 39.96, lon: -83.0, stopCode: null }]).S1.stopCode
    ).toBeNull();
  });
});

describe("SEP-07 snapshot stops index", () => {
  const snapshot = loadStaticSnapshotFromDir(currentDir)!;

  it("keeps all 2,977 SEP-07 stops with stopCode even without a stops bundle", () => {
    expect(Object.keys(snapshot.stopsIndex)).toHaveLength(2977);
    expect(snapshot.stops).toBeUndefined();
    expect(snapshot.stopsIndex.HANMAIN).toEqual({
      stopId: "HANMAIN",
      stopName: "HANSON ST & E MAIN ST",
      stopLat: 39.956658,
      stopLon: -82.779026,
      stopCode: "36",
    });
    expect(Object.values(snapshot.stopsIndex).every((stop) => stop.stopCode !== null)).toBe(true);
  });
});
