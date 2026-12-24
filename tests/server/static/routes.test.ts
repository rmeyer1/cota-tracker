import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import {
  buildRoutesCatalog,
  parseRouteRows,
  parseRoutesCatalog,
} from "../../../server/static/routes";

const routesCsv = [
  "route_id,agency_id,route_short_name,route_long_name,route_type,route_color,route_text_color",
  "030,COTA,30,HILLIARD-OSU,3,00205B,FFFFFF",
  "001,COTA,1,KENNY/LIVINGSTON,3,AF272F,FFFFFF",
  "009,COTA,,No Short Name,0,,",
].join("\n");

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");

describe("parseRouteRows and buildRoutesCatalog", () => {
  it("parses route fields with /api/routes names and null handling", () => {
    expect(parseRouteRows(routesCsv)).toEqual([
      {
        routeId: "030",
        routeShortName: "30",
        routeLongName: "HILLIARD-OSU",
        routeColor: "00205B",
        routeTextColor: "FFFFFF",
        routeType: 3,
      },
      {
        routeId: "001",
        routeShortName: "1",
        routeLongName: "KENNY/LIVINGSTON",
        routeColor: "AF272F",
        routeTextColor: "FFFFFF",
        routeType: 3,
      },
      {
        routeId: "009",
        routeShortName: "009",
        routeLongName: "No Short Name",
        routeColor: null,
        routeTextColor: null,
        routeType: 0,
      },
    ]);
  });

  it("keys the catalog by routeId in sorted order and keeps the last duplicate", () => {
    const catalog = parseRoutesCatalog(
      "route_id,route_short_name,route_long_name,route_type\n001,1,Old,3\n001,1,New,3\n002,2,Second,3\n"
    );
    expect(Object.keys(catalog)).toEqual(["001", "002"]);
    expect(catalog["001"].routeLongName).toBe("New");
  });

  it("skips rows without a route_id and maps non-numeric route_type to null", () => {
    const catalog = buildRoutesCatalog(
      parseRouteRows("route_id,route_short_name,route_long_name,route_type\n,x,Bad,3\n003,3,Third,\n")
    );
    expect(Object.keys(catalog)).toEqual(["003"]);
    expect(catalog["003"].routeType).toBeNull();
  });
});

describe("SEP-07 snapshot routes catalog", () => {
  const snapshot = loadStaticSnapshotFromDir(currentDir)!;

  it("exposes all 43 routes including 030 HILLIARD-OSU with SEP-07 values", () => {
    expect(Object.keys(snapshot.routesCatalog)).toHaveLength(43);
    expect(snapshot.routesCatalog["030"]).toEqual({
      routeId: "030",
      routeShortName: "30",
      routeLongName: "HILLIARD-OSU",
      routeColor: "00205B",
      routeTextColor: "FFFFFF",
      routeType: 3,
    });
    expect(snapshot.routesCatalog["005"].routeColor).toBe("00205B");
    expect(snapshot.routesCatalog["006"].routeColor).toBe("AF272F");
    expect(snapshot.routesCatalog["007"].routeColor).toBe("AF272F");
  });

  it("catalog route IDs equal the routeShapes keys of the same snapshot", () => {
    expect(Object.keys(snapshot.routesCatalog).sort()).toEqual(
      Object.keys(snapshot.shapes.routeShapes).sort()
    );
  });
});
