import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { describeStaticStatus } from "../../../server/static/diagnostics";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";
import type { RawVehiclePosition } from "../../../server/gtfs-realtime-types";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;
const NOW = Date.UTC(2026, 11, 24, 12, 0, 0);

function vehicle(routeId: string): RawVehiclePosition {
  return {
    vehicleId: "v1",
    tripId: "1075660",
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

describe("static status catalog and parity (#78)", () => {
  it("reports catalog route/stop counts and parity for the SEP-07 bundle", () => {
    const store = createStaticBundleStore();
    store.set(snapshot);
    const status = describeStaticStatus(store, [vehicle("030")], NOW);
    expect(status.loaded).toBe(true);
    expect(status.staticVersion).toBe("2026-SEP-07-BB_20260924");
    expect(status.routeCount).toBe(43);
    expect(status.routesCatalogCount).toBe(43);
    expect(status.stopCount).toBe(2977);
    expect(status.parity).toEqual({
      ok: true,
      catalogRoutes: 43,
      tripRoutes: 40,
      vehicleRoutes: 1,
      missingFromCatalog: [],
    });
  });

  it("surfaces a vehicle route missing from the catalog", () => {
    const store = createStaticBundleStore();
    store.set(snapshot);
    const status = describeStaticStatus(store, [vehicle("030"), vehicle("999")], NOW);
    expect(status.parity.ok).toBe(false);
    expect(status.parity.missingFromCatalog).toEqual(["999"]);
  });

  it("reports an unloaded bundle before bootstrap completes", () => {
    const status = describeStaticStatus(createStaticBundleStore(), [], NOW);
    expect(status.loaded).toBe(false);
    expect(status.routesCatalogCount).toBe(0);
    expect(status.parity.ok).toBe(false);
  });
});

describe("v1 static delivery stays off Postgres", () => {
  const serverDir = path.resolve(import.meta.dirname, "..", "..", "..", "server");

  it("does not import storage or Postgres in v1 static handlers", () => {
    for (const rel of [
      "delivery/staticRoutes.ts",
      "delivery/etaRoutes.ts",
      "delivery/etaService.ts",
      "static/nearby.ts",
      "static/v1-reads.ts",
    ]) {
      const source = fs.readFileSync(path.join(serverDir, rel), "utf8");
      expect(source, rel).not.toMatch(/from\s+["'][^"']*storage["']/);
      expect(source, rel).not.toMatch(/from\s+["']pg["']/);
      expect(source, rel).not.toMatch(/drizzle/);
    }
  });
});
