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
    ...overrides,
  };
}

describe("bootstrapStaticBundles", () => {
  it("publishes the local snapshot without probing upstream by default", async () => {
    const d = deps({});
    const result = await bootstrapStaticBundles(d);
    expect(result).toEqual({ staticVersion: "2026-JAN", refreshed: false });
    expect(d.store.current()?.staticVersion).toBe("2026-JAN");
  });

  it("waits for startup polling init before loading local files", async () => {
    const waitForInit = vi.fn(async () => undefined);
    const d = deps({ waitForInit });
    await bootstrapStaticBundles(d);
    expect(waitForInit).toHaveBeenCalledTimes(1);
  });

  it("still serves local bundles when startup polling init rejects", async () => {
    const d = deps({
      waitForInit: async () => {
        throw new Error("polling failed");
      },
    });
    const result = await bootstrapStaticBundles(d);
    expect(result).toEqual({ staticVersion: "2026-JAN", refreshed: false });
    expect(d.store.current()?.staticVersion).toBe("2026-JAN");
  });

  it("returns null version when no local GTFS files exist and no probe is configured", async () => {
    const d = deps({ loadLocal: () => null });
    expect(await bootstrapStaticBundles(d)).toEqual({ staticVersion: null, refreshed: false });
    expect(d.store.current()).toBeNull();
  });
});
