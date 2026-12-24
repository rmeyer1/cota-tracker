import { describe, expect, it, vi } from "vitest";
import { createStaticRefresher, shouldRefresh, type UpstreamProbe } from "../../../server/static/refresh";
import { probeUpstreamGtfs } from "../../../server/static/upstream";
import { buildStaticSnapshot, type StaticSnapshotInput } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";

function snapshot(version: string, shapeLat = 40.0) {
  const input: StaticSnapshotInput = {
    feedInfo: `feed_version\n${version}\n`,
    shapes: [
      "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence,shape_dist_traveled",
      `s1,${shapeLat},-83.0,1,0`,
      `s1,${shapeLat + 0.001},-83.0,2,0.111`,
    ].join("\n"),
    trips: [
      "route_id,service_id,trip_id,trip_headsign,direction_id,shape_id",
      "001,S1,T1,Downtown,0,s1",
    ].join("\n"),
    routes: "route_id,route_short_name\n001,1\n",
  };
  return buildStaticSnapshot(input);
}

describe("shouldRefresh", () => {
  it("refreshes on a new ETag or Last-Modified, not on 304", () => {
    const prev: UpstreamProbe = { etag: '"a"', lastModified: "Mon, 01 Jan 2026" };
    expect(shouldRefresh(prev, { etag: '"b"', lastModified: "Mon, 01 Jan 2026" })).toBe(true);
    expect(shouldRefresh(prev, { etag: '"a"', lastModified: "Tue, 02 Jan 2026" })).toBe(true);
    expect(shouldRefresh(prev, { ...prev, notModified: true })).toBe(false);
    expect(shouldRefresh(prev, { ...prev })).toBe(false);
    expect(shouldRefresh(null, prev)).toBe(false);
  });
});

describe("createStaticRefresher", () => {
  it("does not reload while upstream headers are unchanged", async () => {
    const store = createStaticBundleStore();
    store.set(snapshot("v1"));
    const reload = vi.fn(async () => snapshot("v2"));
    const probe = vi.fn(async () => ({ etag: '"a"', lastModified: null }));
    const refresher = createStaticRefresher({ store, probe, reload });

    expect((await refresher.check()).reason).toBe("unchanged");
    expect((await refresher.check()).reason).toBe("unchanged");
    expect(reload).not.toHaveBeenCalled();
    expect(store.current()?.staticVersion).toBe("v1");
  });

});

describe("createStaticRefresher change handling", () => {
  it("reloads and swaps the bundle when ETag changes, persisting the new version", async () => {
    const store = createStaticBundleStore();
    store.set(snapshot("v1"));
    const persisted: string[] = [];
    const replies: UpstreamProbe[] = [
      { etag: '"a"', lastModified: null },
      { etag: '"b"', lastModified: null },
    ];
    const reload = vi.fn(async () => snapshot("v2"));
    const refresher = createStaticRefresher({
      store,
      probe: async () => replies.shift()!,
      reload,
      persistVersion: async (version) => {
        persisted.push(version);
      },
    });

    expect((await refresher.check()).refreshed).toBe(false);
    const second = await refresher.check();
    expect(second).toEqual({ refreshed: true, reason: "changed", staticVersion: "v2" });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(persisted).toEqual(["v2"]);
    expect(store.current()?.staticVersion).toBe("v2");
    expect(store.byVersion("v1")).not.toBeNull();
    expect(store.versions().sort()).toEqual(["v1", "v2"]);
  });

  it("skips replacing the bundle when the reloaded feed has the same staticVersion", async () => {
    const store = createStaticBundleStore();
    store.set(snapshot("v1"));
    const replies: UpstreamProbe[] = [
      { etag: '"a"', lastModified: null },
      { etag: '"b"', lastModified: null },
    ];
    const refresher = createStaticRefresher({
      store,
      probe: async () => replies.shift()!,
      reload: async () => snapshot("v1"),
    });
    await refresher.check();
    expect(await refresher.check()).toEqual({
      refreshed: false,
      reason: "same-version",
      staticVersion: "v1",
    });
  });

});

describe("createStaticRefresher failure handling", () => {
  it("keeps serving the old bundle when the probe fails", async () => {
    const store = createStaticBundleStore();
    store.set(snapshot("v1"));
    const refresher = createStaticRefresher({
      store,
      probe: async () => {
        throw new Error("network down");
      },
      reload: async () => snapshot("v2"),
    });
    expect(await refresher.check()).toEqual({
      refreshed: false,
      reason: "probe-failed",
      staticVersion: "v1",
    });
  });

  it("seeded probes still detect a later change", async () => {
    const store = createStaticBundleStore();
    store.set(snapshot("v1"));
    let calls = 0;
    const refresher = createStaticRefresher({
      store,
      probe: async () => {
        calls++;
        return calls === 1 ? { etag: '"a"', lastModified: null } : { etag: '"b"', lastModified: null };
      },
      reload: async () => snapshot("v2"),
    });
    refresher.seed({ etag: '"seed"', lastModified: null });
    const result = await refresher.check();
    expect(result.refreshed).toBe(true);
    expect(result.staticVersion).toBe("v2");
  });
});

describe("probeUpstreamGtfs", () => {
  it("sends conditional headers and reports 304 as notModified", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.method).toBe("HEAD");
      expect(init?.headers).toEqual({
        "If-None-Match": '"a"',
        "If-Modified-Since": "Mon, 01 Jan 2026",
      });
      return new Response(null, { status: 304 });
    });
    const probe = await probeUpstreamGtfs(
      { etag: '"a"', lastModified: "Mon, 01 Jan 2026" },
      fetchImpl as unknown as typeof fetch,
    );
    expect(probe).toEqual({
      etag: '"a"',
      lastModified: "Mon, 01 Jan 2026",
      notModified: true,
    });
  });

  it("returns fresh ETag and Last-Modified from a 200 response", async () => {
    const fetchImpl = async () =>
      new Response(null, {
        status: 200,
        headers: { etag: '"new"', "last-modified": "Tue, 02 Jan 2026" },
      });
    const probe = await probeUpstreamGtfs(null, fetchImpl as unknown as typeof fetch);
    expect(probe).toEqual({ etag: '"new"', lastModified: "Tue, 02 Jan 2026", notModified: false });
  });

  it("falls back to a conditional GET when HEAD is rejected", async () => {
    const calls: string[] = [];
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      calls.push(init?.method ?? "GET");
      return calls.length === 1
        ? new Response(null, { status: 405 })
        : new Response(null, { status: 200, headers: { etag: '"get"' } });
    };
    const probe = await probeUpstreamGtfs(null, fetchImpl as unknown as typeof fetch);
    expect(calls).toEqual(["HEAD", "GET"]);
    expect(probe).toEqual({ etag: '"get"', lastModified: null, notModified: false });
  });

  it("throws on non-OK, non-304 responses", async () => {
    const fetchImpl = async () => new Response(null, { status: 500 });
    await expect(
      probeUpstreamGtfs(null, fetchImpl as unknown as typeof fetch),
    ).rejects.toThrow(/GTFS probe failed: 500/);
  });
});

describe("createStaticRefresher stale feed handling", () => {
  function datedSnapshot(version: string, feedEndDate: string) {
    return buildStaticSnapshot({
      feedInfo: `feed_version,feed_start_date,feed_end_date\n${version},20260101,${feedEndDate}\n`,
      shapes: "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\n",
      trips: "route_id,service_id,trip_id,direction_id,shape_id\n001,S,T1,0,s1\n",
      routes: "route_id,route_short_name\n001,1\n",
    });
  }

  it("reloads when the loaded feed's service window has expired even if headers match", async () => {
    const store = createStaticBundleStore();
    store.set(datedSnapshot("v1", "20260131"));
    const reload = vi.fn(async () => datedSnapshot("v2", "20261231"));
    const probe = vi.fn(async () => ({ etag: '"same"', lastModified: null }));
    const refresher = createStaticRefresher({
      store,
      probe,
      reload,
      now: () => Date.UTC(2026, 11, 24),
    });

    expect(await refresher.check()).toEqual({
      refreshed: true,
      reason: "changed",
      staticVersion: "v2",
    });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(store.current()?.staticVersion).toBe("v2");
  });

  it("records the new upstream marker even when the reloaded version is unchanged", async () => {
    const store = createStaticBundleStore();
    store.set(datedSnapshot("v1", "20261231"));
    const persisted: Array<string | null> = [];
    const refresher = createStaticRefresher({
      store,
      probe: async () => ({ etag: '"new"', lastModified: null }),
      reload: async () => datedSnapshot("v1", "20261231"),
      persistMarker: async (probe) => {
        persisted.push(probe.etag);
      },
      now: () => Date.UTC(2026, 11, 24),
    });
    refresher.seed({ etag: '"old"', lastModified: null });
    const result = await refresher.check();
    expect(result).toEqual({ refreshed: false, reason: "same-version", staticVersion: "v1" });
    expect(persisted).toEqual(['"new"']);
  });
});
