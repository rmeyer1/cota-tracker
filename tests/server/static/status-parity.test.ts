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

describe("server has no Postgres/drizzle runtime dependency", () => {
  const repoRoot = path.resolve(import.meta.dirname, "..", "..", "..");

  function sourceFiles(dir: string): string[] {
    const files: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) files.push(...sourceFiles(full));
      else if (entry.name.endsWith(".ts")) files.push(full);
    }
    return files;
  }

  it("never imports db, storage, pg or drizzle-orm under server/ or shared/", () => {
    const files = [
      ...sourceFiles(path.join(repoRoot, "server")),
      ...sourceFiles(path.join(repoRoot, "shared")),
    ];
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const rel = path.relative(repoRoot, file);
      expect(source, rel).not.toMatch(/from\s+["'](?:[^"']*\/)?(?:db|storage)["']/);
      expect(source, rel).not.toMatch(/from\s+["']pg["']/);
      expect(source, rel).not.toMatch(/from\s+["']drizzle-orm(?:\/[^"']*)?["']/);
      expect(source, rel).not.toMatch(/require\(\s*["'](?:pg|drizzle-orm)/);
    }
  });

  it("removed the Postgres schema, migrations and drizzle config", () => {
    for (const rel of ["shared/schema.ts", "drizzle.config.ts", "server/db.ts", "server/storage.ts", "server/gtfs-db-import.ts", "server/gtfs-version.ts"]) {
      expect(fs.existsSync(path.join(repoRoot, rel)), rel).toBe(false);
    }
  });

  it("does not declare Postgres/Drizzle packages in package.json", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const gone of ["pg", "@types/pg", "drizzle-orm", "drizzle-kit", "drizzle-zod"]) {
      expect(all[gone], gone).toBeUndefined();
    }
    expect(pkg.scripts["db:push"]).toBeUndefined();
  });
});
