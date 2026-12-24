import { describe, expect, it } from "vitest";
import path from "node:path";
import { describeRouteParity } from "../../../server/static/parity";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import type { RawVehiclePosition } from "../../../server/gtfs-realtime-types";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;

function rawVehicle(routeId: string): RawVehiclePosition {
  return {
    vehicleId: "v1",
    tripId: "T1",
    routeId,
    directionId: 0,
    latitude: 39.96,
    longitude: -83.0,
    bearing: 0,
    speed: null,
    timestamp: 1,
    label: "",
    currentStopSequence: null,
    stopId: null,
    currentStatus: null,
  };
}

describe("describeRouteParity", () => {
  it("reports parity when every trip and vehicle route is in the catalog", () => {
    const parity = describeRouteParity(snapshot, [rawVehicle("030"), rawVehicle("001")]);
    expect(parity).toMatchObject({
      ok: true,
      catalogRoutes: 43,
      vehicleRoutes: 2,
      missingFromCatalog: [],
    });
    expect(parity.tripRoutes).toBe(40);
  });

  it("surfaces a route missing from the catalog", () => {
    const parity = describeRouteParity(snapshot, [rawVehicle("030"), rawVehicle("999")]);
    expect(parity.ok).toBe(false);
    expect(parity.missingFromCatalog).toEqual(["999"]);
  });

  it("reports no parity before the bundle is loaded", () => {
    expect(describeRouteParity(null, [rawVehicle("001")])).toMatchObject({
      ok: false,
      catalogRoutes: 0,
      missingFromCatalog: ["001"],
    });
  });
});
