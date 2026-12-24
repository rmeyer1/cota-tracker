import { describe, expect, it } from "vitest";
import {
  countVehiclesByRoute,
  filteredVehicleCount,
  matchesRouteFilter,
  toggleRouteFilter,
  totalVehicles,
} from "../../client/src/domain/vehicleFilter";
import { fixtureSnapshots } from "../../client/src/transport/fixtureSnapshots";

describe("route multi-filter", () => {
  it("toggles route ids on and off while preserving selection order", () => {
    const one = toggleRouteFilter([], "010");
    expect(one).toEqual(["010"]);
    const two = toggleRouteFilter(one, "001");
    expect(two).toEqual(["010", "001"]);
    expect(toggleRouteFilter(two, "010")).toEqual(["001"]);
  });

  it("matches every route when the filter is empty", () => {
    expect(matchesRouteFilter("010", [])).toBe(true);
    expect(matchesRouteFilter("010", ["010"])).toBe(true);
    expect(matchesRouteFilter("010", ["001"])).toBe(false);
  });

  it("counts live vehicles per route and across the active filter", () => {
    const snapshot = fixtureSnapshots[0];
    const counts = countVehiclesByRoute(snapshot);
    expect(totalVehicles(snapshot)).toBe(snapshot.vehicles.length);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(snapshot.vehicles.length);
    const firstRoute = snapshot.vehicles[0].routeId;
    expect(filteredVehicleCount(counts, [firstRoute])).toBe(counts[firstRoute]);
    expect(filteredVehicleCount(counts, [])).toBe(snapshot.vehicles.length);
    expect(countVehiclesByRoute(null)).toEqual({});
    expect(totalVehicles(null)).toBe(0);
  });
});
