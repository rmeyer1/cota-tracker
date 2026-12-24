import { describe, expect, it } from "vitest";
import { parseCsv } from "../../../server/gtfs-csv";
import { parseFeedVersion, parseShapeRows, parseTripRows } from "../../../server/static/rows";
import { deriveStaticVersion, hashGtfsInputs, sanitizeVersion } from "../../../server/static/version";

describe("parseCsv", () => {
  it("handles BOM, quoted fields and comma-containing values", () => {
    const csv = '\uFEFFid,name,note\n1,"Main St, East","He said ""hi"""\n2,Simple,\n';
    expect(parseCsv(csv)).toEqual([
      { id: "1", name: "Main St, East", note: 'He said "hi"' },
      { id: "2", name: "Simple", note: "" },
    ]);
  });

  it("returns no rows for header-only or empty input", () => {
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("id,name\n")).toEqual([]);
  });
});

describe("GTFS row parsers", () => {
  it("parses shape rows and ignores invalid coordinates", () => {
    const csv = [
      "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence,shape_dist_traveled",
      "10,40.0,-83.0,1,0",
      "10,40.1,-83.1,2,",
      "10,bad,-83.1,3,0.2",
    ].join("\n");
    expect(parseShapeRows(csv)).toEqual([
      { shapeId: "10", lat: 40.0, lon: -83.0, sequence: 1, distTraveled: 0 },
      { shapeId: "10", lat: 40.1, lon: -83.1, sequence: 2, distTraveled: null },
    ]);
  });

  it("parses trip rows with direction_id 0/1 and optional fields", () => {
    const csv = [
      "route_id,service_id,trip_id,trip_headsign,direction_id,shape_id",
      "001,S1,T1,Downtown,0,100",
      "002,S1,T2,East,1,",
      "003,S1,T3,,,",
    ].join("\n");
    expect(parseTripRows(csv)).toEqual([
      { tripId: "T1", routeId: "001", shapeId: "100", directionId: 0, headsign: "Downtown" },
      { tripId: "T2", routeId: "002", shapeId: null, directionId: 1, headsign: "East" },
      { tripId: "T3", routeId: "003", shapeId: null, directionId: null, headsign: null },
    ]);
  });

  it("reads feed_version from feed_info.txt", () => {
    expect(parseFeedVersion("feed_version\n2026-JAN\n")).toBe("2026-JAN");
    expect(parseFeedVersion("feed_version\n\n")).toBeNull();
  });
});

describe("staticVersion derivation", () => {
  it("prefers feed_info feed_version when present", () => {
    expect(deriveStaticVersion("2026-JAN-05", { "shapes.txt": "a" })).toBe("2026-JAN-05");
  });

  it("hashes the GTFS inputs when feed_version is absent", () => {
    const version = deriveStaticVersion(null, { "shapes.txt": "a", "trips.txt": "b" });
    expect(version).toMatch(/^sha256-[0-9a-f]{16}$/);
    expect(deriveStaticVersion("", { "shapes.txt": "a", "trips.txt": "b" })).toBe(version);
  });

  it("is deterministic and independent of input key order", () => {
    const a = hashGtfsInputs({ "shapes.txt": "a", "trips.txt": "b" });
    const b = hashGtfsInputs({ "trips.txt": "b", "shapes.txt": "a" });
    expect(a).toBe(b);
  });

  it("changes when any GTFS input content changes", () => {
    const a = hashGtfsInputs({ "shapes.txt": "a", "trips.txt": "b" });
    const b = hashGtfsInputs({ "shapes.txt": "a", "trips.txt": "c" });
    expect(a).not.toBe(b);
  });

  it("sanitizes feed versions for URLs while keeping normal versions intact", () => {
    expect(sanitizeVersion("2026-JAN-05-BB_20251230")).toBe("2026-JAN-05-BB_20251230");
    expect(sanitizeVersion(" 2026 / JAN 05 ")).toBe("2026-JAN-05");
    expect(sanitizeVersion("   ")).toBe("");
  });
});
