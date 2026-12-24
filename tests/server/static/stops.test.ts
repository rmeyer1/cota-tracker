import { describe, expect, it } from "vitest";
import { buildStopBundle, parseStopRows } from "../../../server/static/stops";
import { stopBundleV2Schema } from "../../../shared/contract";

const stopCsv = [
  "stop_id,stop_code,stop_name,stop_lat,stop_lon",
  "S1,101,Main St & High St,39.96,-83.0",
  "S2,102,Main St & 5th Ave,39.97,-83.01",
  "S3,,Unused Stop,40.0,-82.9",
].join("\n");

const tripRows = [
  { tripId: "T1", routeId: "001", shapeId: "s1", directionId: 0 as const, headsign: "East" },
  { tripId: "T2", routeId: "001", shapeId: "s2", directionId: 1 as const, headsign: "West" },
  { tripId: "T3", routeId: "002", shapeId: "s3", directionId: 0 as const, headsign: null },
];

describe("buildStopBundle", () => {
  const stops = parseStopRows(stopCsv);

  it("parses valid stops and keeps their names", () => {
    expect(stops).toEqual([
      { stopId: "S1", stopName: "Main St & High St", lat: 39.96, lon: -83.0, stopCode: "101" },
      { stopId: "S2", stopName: "Main St & 5th Ave", lat: 39.97, lon: -83.01, stopCode: "102" },
      { stopId: "S3", stopName: "Unused Stop", lat: 40.0, lon: -82.9, stopCode: null },
    ]);
  });

  it("indexes stops served by each route and omits unreferenced stops", () => {
    const bundle = buildStopBundle(
      stops,
      tripRows,
      { T1: ["S1", "S2"], T2: ["S1"] },
      "v1",
      ["001", "002", "003"]
    );
    expect(stopBundleV2Schema.safeParse(bundle).success).toBe(true);
    expect(bundle.v).toBe(2);
    expect(bundle.staticVersion).toBe("v1");
    expect(bundle.routeStops).toEqual({
      "001": ["S1", "S2"],
      "002": [],
      "003": [],
    });
    expect(Object.keys(bundle.stops).sort()).toEqual(["S1", "S2"]);
    expect(bundle.stops.S1.stopName).toBe("Main St & High St");
  });

  it("drops stop ids missing from stops.txt and unknown trips", () => {
    const bundle = buildStopBundle(
      stops,
      tripRows,
      { T1: ["S1", "MISSING"], T9: ["S2"] },
      "v1"
    );
    expect(bundle.routeStops).toEqual({ "001": ["S1"] });
    expect(Object.keys(bundle.stops)).toEqual(["S1"]);
  });
});
