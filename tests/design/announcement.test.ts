import { describe, expect, it } from "vitest";
import { selectionAnnouncement } from "../../client/src/domain/announcement";
import { buildVehicleList } from "../../client/src/domain/vehicleList";
import type { VehicleDetail } from "../../client/src/domain/vehicleDetail";
import type { TripMapV2, VehiclesSnapshotV2 } from "../../shared/contract";

const routes = [
  { routeId: "001", routeShortName: "1", routeColor: "AF272F" },
  { routeId: "010", routeShortName: "10", routeColor: null },
];

const detail: VehicleDetail = {
  vehicleId: "11316",
  routeId: "010",
  routeBadge: "10",
  routeColor: null,
  headsign: "Broad St",
  nextStop: null,
  fixAge: null,
  status: null,
  speedMph: null,
  bearing: null,
  tripId: "T1",
  stopSequence: null,
};

describe("selection announcements", () => {
  it("announces a selected vehicle with route and headsign", () => {
    expect(
      selectionAnnouncement({ vehicle: detail, stop: null, selectedRouteIds: [], routes })
    ).toBe("Selected bus 11316 on route 10 toward Broad St.");
  });

  it("announces a selected stop ahead of route filters", () => {
    expect(
      selectionAnnouncement({
        vehicle: null,
        stop: { stopId: "S1", stopName: "Broad & High" },
        selectedRouteIds: ["001"],
        routes,
      })
    ).toBe("Selected stop Broad & High.");
  });

  it("announces one or many selected routes", () => {
    expect(
      selectionAnnouncement({ vehicle: null, stop: null, selectedRouteIds: ["001"], routes })
    ).toBe("Route 1 selected.");
    expect(
      selectionAnnouncement({
        vehicle: null,
        stop: null,
        selectedRouteIds: ["001", "010"],
        routes,
      })
    ).toBe("2 routes selected: 1, 10.");
  });

  it("returns an empty line when nothing is selected", () => {
    expect(
      selectionAnnouncement({ vehicle: null, stop: null, selectedRouteIds: [], routes })
    ).toBe("");
  });
});

describe("keyboard vehicle list", () => {
  const snapshot: VehiclesSnapshotV2 = {
    v: 2,
    feedTime: 100,
    serverTime: 105000,
    staticVersion: "v1",
    vehicles: [
      {
        id: "b10",
        routeId: "010",
        tripId: "T1",
        shapeId: null,
        directionId: 0,
        lat: 39.96,
        lon: -83,
        bearing: 90,
        speed: null,
        timestamp: 100,
        stopId: null,
        stopSequence: null,
      },
      {
        id: "b1",
        routeId: "001",
        tripId: "T2",
        shapeId: null,
        directionId: 0,
        lat: 39.96,
        lon: -83,
        bearing: 90,
        speed: null,
        timestamp: 100,
        stopId: null,
        stopSequence: null,
      },
    ],
  };
  const tripMap: TripMapV2 = {
    T1: { routeId: "010", shapeId: null, directionId: 0, headsign: "Broad St" },
    T2: { routeId: "001", shapeId: null, directionId: 0, headsign: "Cleveland Ave" },
  };

  it("sorts rows numerically by route badge and carries headsigns", () => {
    const rows = buildVehicleList({ snapshot, routes, tripMap });
    expect(rows.map((r) => r.vehicleId)).toEqual(["b1", "b10"]);
    expect(rows[0].routeColor).toBe("AF272F");
    expect(rows[1].headsign).toBe("Broad St");
  });

  it("returns an empty list without a snapshot or routes", () => {
    expect(buildVehicleList({ snapshot: null, routes, tripMap })).toEqual([]);
    const rows = buildVehicleList({ snapshot, routes: [], tripMap: null });
    expect(rows[0].routeBadge).toBe("1");
    expect(rows[0].headsign).toBeNull();
  });
});
