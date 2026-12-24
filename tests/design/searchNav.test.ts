import { describe, expect, it } from "vitest";
import { searchAll } from "../../client/src/domain/search";
import {
  flattenSearchGroups,
  moveSearchIndex,
} from "../../client/src/domain/searchNav";

const sources = {
  routes: [
    {
      routeId: "001",
      routeShortName: "1",
      routeLongName: "High St",
      routeColor: "2563eb",
    },
  ],
  stops: [
    { stopId: "S1", stopName: "High & Broad", lat: 39.96, lon: -83.0 },
    { stopId: "S2", stopName: "High & Long", lat: 39.97, lon: -83.01 },
  ],
};

describe("search keyboard navigation", () => {
  const groups = searchAll("high", sources);
  const items = flattenSearchGroups(groups);

  it("flattens results in route, stop, place order with stable ids", () => {
    expect(items.slice(0, 3).map((item) => item.id)).toEqual([
      "search-route-001",
      "search-stop-S1",
      "search-stop-S2",
    ]);
    expect(items.length).toBe(groups.total);
    expect(items[0].selection).toEqual({ kind: "route", routeId: "001" });
    expect(items[1].selection).toEqual({
      kind: "stop",
      stopId: "S1",
      stopName: "High & Broad",
      lat: 39.96,
      lon: -83.0,
    });
  });

  it("returns no items before a query is made", () => {
    expect(flattenSearchGroups(null)).toEqual([]);
  });

  it("moves the active index within bounds", () => {
    expect(moveSearchIndex(0, 1, 3)).toBe(1);
    expect(moveSearchIndex(2, 1, 3)).toBe(2);
    expect(moveSearchIndex(0, -1, 3)).toBe(0);
    expect(moveSearchIndex(-1, 1, 3)).toBe(0);
    expect(moveSearchIndex(-1, -1, 3)).toBe(0);
  });

  it("returns -1 when there are no results to navigate", () => {
    expect(moveSearchIndex(0, 1, 0)).toBe(-1);
    expect(moveSearchIndex(-1, -1, 0)).toBe(-1);
  });
});
