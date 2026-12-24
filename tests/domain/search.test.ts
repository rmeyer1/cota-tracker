import { describe, expect, it } from "vitest";
import { searchAll, countSearchGroup } from "../../client/src/domain/search";
import { stopSearchSources } from "../../client/src/domain/searchSources";
import type { StopBundleV2 } from "../../shared/contract";

const routes = [
  { routeId: "001", routeShortName: "1", routeLongName: "Cleveland Ave", routeColor: "AF272F" },
  { routeId: "010", routeShortName: "10", routeLongName: "Broad St", routeColor: null },
];
const stops = [
  { stopId: "S1", stopName: "Broad & High", lat: 39.96, lon: -83 },
  { stopId: "S2", stopName: "Main & 3rd", lat: 39.95, lon: -83.01 },
];

describe("instant search", () => {
  it("groups route, stop and place hits for one query", () => {
    const result = searchAll("broad", { routes, stops });
    expect(result.routes.map((hit) => hit.routeId)).toEqual(["010"]);
    expect(result.stops.map((hit) => hit.stopId)).toEqual(["S1"]);
    expect(result.total).toBe(2);
  });

  it("covers places by name and alias", () => {
    const result = searchAll("airport", { routes, stops });
    expect(result.places.map((hit) => hit.id)).toContain("airport");
    expect(result.places[0].kind).toBe("place");
  });

  it("returns empty groups for blank queries", () => {
    const result = searchAll("   ", { routes, stops });
    expect(result).toEqual({ routes: [], stops: [], places: [], total: 0 });
  });

  it("labels result groups and flattens stop bundles for search", () => {
    expect(countSearchGroup("routes")).toBe("Routes");
    expect(countSearchGroup("stops")).toBe("Stops");
    expect(countSearchGroup("places")).toBe("Places");
    const bundle: StopBundleV2 = {
      v: 2,
      staticVersion: "v",
      stops: { S1: { stopName: "Broad & High", lat: 39.96, lon: -83 } },
      routeStops: {},
    };
    expect(stopSearchSources(bundle)).toEqual([
      { stopId: "S1", stopName: "Broad & High", lat: 39.96, lon: -83 },
    ]);
    expect(stopSearchSources(null)).toEqual([]);
  });
});
