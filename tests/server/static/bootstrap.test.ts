import { describe, expect, it, vi } from "vitest";
import { bootstrapStaticBundles, type StaticBootstrapDeps } from "../../../server/static/bootstrap";
import { buildStaticSnapshot } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";

function localSnapshot(version = "2026-JAN") {
  return buildStaticSnapshot({
    feedInfo: `feed_version\n${version}\n`,
    shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\ns1,40.001,-83.0,2\n",
    trips: "route_id,service_id,trip_id,direction_id,shape_id\n001,S,T1,0,s1\n",
    routes: "route_id,route_short_name\n001,1\n",
  });
}

function deps(overrides: Partial<StaticBootstrapDeps>): StaticBootstrapDeps {
  return {
    store: createStaticBundleStore(),
    loadLocal: () => localSnapshot(),
    readStoredVersion: async () => ({ configured: true, version: "2026-JAN" }),
    writeStoredVersion: vi.fn(async () => {}),
    hasData: async () => true,
    reimport: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("bootstrapStaticBundles", () => {
  it("publishes the local snapshot and skips DB re-import when versions match", async () => {
    const d = deps({});
    const result = await bootstrapStaticBundles(d);
    expect(result).toEqual({ staticVersion: "2026-JAN", reloadedDb: false });
    expect(d.store.current()?.staticVersion).toBe("2026-JAN");
    expect(d.reimport).not.toHaveBeenCalled();
  });

  it("re-imports the DB and records the new version when the stored version differs", async () => {
    const d = deps({ readStoredVersion: async () => ({ configured: true, version: "2025-DEC" }) });
    const result = await bootstrapStaticBundles(d);
    expect(result).toEqual({ staticVersion: "2026-JAN", reloadedDb: true });
    expect(d.reimport).toHaveBeenCalledTimes(1);
    expect(d.writeStoredVersion).toHaveBeenCalledWith("2026-JAN");
  });

});

describe("bootstrapStaticBundles without usable DB", () => {
  it("does not re-import when the DB has no data yet", async () => {
    const d = deps({
      readStoredVersion: async () => ({ configured: true, version: null }),
      hasData: async () => false,
    });
    const result = await bootstrapStaticBundles(d);
    expect(result.reloadedDb).toBe(false);
    expect(d.reimport).not.toHaveBeenCalled();
  });

  it("still serves local bundles when the DB is not configured", async () => {
    const d = deps({
      readStoredVersion: async () => ({ configured: false, version: null }),
      hasData: async () => {
        throw new Error("DB_NOT_CONFIGURED");
      },
    });
    const result = await bootstrapStaticBundles(d);
    expect(result).toEqual({ staticVersion: "2026-JAN", reloadedDb: false });
    expect(d.store.current()?.staticVersion).toBe("2026-JAN");
  });

  it("keeps the DB marker unchanged when re-import fails", async () => {
    const d = deps({
      readStoredVersion: async () => ({ configured: true, version: "2025-DEC" }),
      reimport: async () => {
        throw new Error("DB down");
      },
    });
    const result = await bootstrapStaticBundles(d);
    expect(result.reloadedDb).toBe(false);
    expect(d.writeStoredVersion).not.toHaveBeenCalled();
    expect(d.store.current()?.staticVersion).toBe("2026-JAN");
  });

  it("returns null version when no local GTFS files exist", async () => {
    const d = deps({ loadLocal: () => null });
    expect(await bootstrapStaticBundles(d)).toEqual({ staticVersion: null, reloadedDb: false });
    expect(d.store.current()).toBeNull();
  });
});
