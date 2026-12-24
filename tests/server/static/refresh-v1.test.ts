import { describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { registerStaticRoutes } from "../../../server/delivery/staticRoutes";
import { createStaticRefresher } from "../../../server/static/refresh";
import { reloadStaticFromUpstream, type ReloadDeps } from "../../../server/static/reload";
import { buildStaticSnapshot } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";

function snapshot(version: string, routeId: string, longName: string) {
  return buildStaticSnapshot({
    feedInfo: `feed_version\n${version}\n`,
    shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\n",
    trips: `route_id,service_id,trip_id,direction_id,shape_id\n${routeId},S,T1,0,s1\n`,
    routes: `route_id,route_short_name,route_long_name\n${routeId},X,${longName}\n`,
    stops: "stop_id,stop_code,stop_name,stop_lat,stop_lon\nS1,101,Main,39.96,-83.0\n",
  });
}

async function serve(store: ReturnType<typeof createStaticBundleStore>) {
  const app = express();
  registerStaticRoutes(app, { store });
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { server, url: `http://127.0.0.1:${port}` };
}

describe("reloadStaticFromUpstream", () => {
  it("swaps the v1 bundle even when the DB import fails", async () => {
    const store = createStaticBundleStore();
    store.set(snapshot("v1", "001", "OLD"));
    const next = snapshot("v2", "030", "HILLIARD-OSU");
    const logs: string[] = [];
    const deps: ReloadDeps = {
      download: async () => {},
      loadSnapshot: () => next,
      reimport: async () => {
        throw new Error("DB down");
      },
      log: (message) => logs.push(message),
    };
    const refresher = createStaticRefresher({
      store,
      probe: async () => ({ etag: '"new"', lastModified: null }),
      reload: () => reloadStaticFromUpstream("/unused", deps),
    });
    refresher.seed({ etag: '"old"', lastModified: null });
    const result = await refresher.check();
    expect(result).toEqual({ refreshed: true, reason: "changed", staticVersion: "v2" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(logs.some((line) => line.includes("re-import failed"))).toBe(true);

    const { server, url } = await serve(store);
    const body = await (await fetch(`${url}/api/routes`)).json();
    expect(body.routes.map((r: any) => r.routeId)).toEqual(["030"]);
    expect(body.routes[0].routeLongName).toBe("HILLIARD-OSU");
    server.close();
  });

  it("returns null when no snapshot can be built", async () => {
    const reimport = vi.fn(async () => {});
    const reloaded = await reloadStaticFromUpstream("/unused", {
      download: async () => {},
      loadSnapshot: () => null,
      reimport,
    });
    expect(reloaded).toBeNull();
    expect(reimport).not.toHaveBeenCalled();
  });
});
