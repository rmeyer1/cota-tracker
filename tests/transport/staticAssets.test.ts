import { beforeEach, describe, expect, it } from "vitest";
import {
  clearStaticAssetCache,
  loadStaticAsset,
  StaticAssetsError,
} from "../../client/src/transport/staticAssets";
import { fixtureShapeBundle, fixtureStopBundle } from "../../client/src/transport/fixtureStatic";
import type { ShapeBundleV2, StopBundleV2 } from "../../shared/contract";

const VERSION_A = "2026-A";
const VERSION_B = "2026-B";

const shapesA: ShapeBundleV2 = {
  v: 2,
  staticVersion: VERSION_A,
  shapes: { s1: { lon: [-83, -83.01], lat: [39.96, 39.97], cumM: [0, 1000] } },
  routeShapes: { "001": [{ shapeId: "s1", directionId: 0 }] },
};
const stopsA: StopBundleV2 = {
  v: 2,
  staticVersion: VERSION_A,
  stops: { S1: { stopName: "Main", lat: 39.96, lon: -83 } },
  routeStops: { "001": ["S1"], "002": [] },
};
const shapesB: ShapeBundleV2 = {
  ...shapesA,
  staticVersion: VERSION_B,
  routeShapes: { "002": [{ shapeId: "s1", directionId: 1 }] },
};
const stopsB: StopBundleV2 = { ...stopsA, staticVersion: VERSION_B };

interface Call {
  url: string;
}

function payloadFor(url: string): unknown {
  const kind = url.includes("/static/shapes") ? "shapes" : "stops";
  const versionB = url.includes(VERSION_B);
  if (kind === "shapes") return versionB ? shapesB : shapesA;
  return versionB ? stopsB : stopsA;
}

function makeFetch(calls: Call[], fail = false): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push({ url });
    if (fail) throw new TypeError("network down");
    if (url.includes("version=unknown")) {
      return new Response(JSON.stringify({ error: "Unknown staticVersion" }), { status: 404 });
    }
    return new Response(JSON.stringify(payloadFor(url)), { status: 200 });
  }) as typeof fetch;
}

beforeEach(() => {
  clearStaticAssetCache();
});

describe("versioned static asset loading", () => {
  it("requests the shapes bundle with ?version= and caches it across route switches", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls);

    const first = await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl });
    const second = await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`/api/v2/static/shapes?version=${VERSION_A}`);
    expect(first.routeShapes["001"]).toHaveLength(1);
    expect(second).toBe(first);
  });

  it("fetches once per version and reuses cached versions when switching back", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls);

    await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl });
    await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_B, { fetchImpl });
    await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl });

    expect(calls.map((call) => call.url)).toEqual([
      `/api/v2/static/shapes?version=${VERSION_A}`,
      `/api/v2/static/shapes?version=${VERSION_B}`,
    ]);
  });

  it("caches stops separately from shapes for the same version", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls);

    const shapes = await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl });
    const stops = await loadStaticAsset<StopBundleV2>("stops", VERSION_A, { fetchImpl });
    await loadStaticAsset<StopBundleV2>("stops", VERSION_A, { fetchImpl });

    expect(calls.map((call) => call.url)).toEqual([
      `/api/v2/static/shapes?version=${VERSION_A}`,
      `/api/v2/static/stops?version=${VERSION_A}`,
    ]);
    expect(shapes.v).toBe(2);
    expect(stops.routeStops["001"]).toEqual(["S1"]);
  });

  it("deduplicates concurrent requests for the same asset and version", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls);

    const [one, two] = await Promise.all([
      loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl }),
      loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl }),
    ]);

    expect(calls).toHaveLength(1);
    expect(one).toBe(two);
  });

  it("fails on an unknown version when offline fallback is disabled", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls);

    await expect(loadStaticAsset("shapes", "unknown", { fetchImpl })).rejects.toBeInstanceOf(
      StaticAssetsError
    );
    expect(calls.map((call) => call.url)).toEqual(["/api/v2/static/shapes?version=unknown"]);
  });

  it("uses matching fixtures when a requested version is unknown to the local backend", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls);

    const shapes = await loadStaticAsset<ShapeBundleV2>("shapes", "unknown", {
      fetchImpl,
      offlineFallback: true,
    });

    expect(calls.map((call) => call.url)).toEqual(["/api/v2/static/shapes?version=unknown"]);
    expect(shapes).toEqual(fixtureShapeBundle);
  });

  it("throws when the API responds with an error and offline fallback is disabled", async () => {
    const failing: typeof fetch = async () => new Response("unavailable", { status: 503 });
    await expect(loadStaticAsset("shapes", VERSION_A, { fetchImpl: failing })).rejects.toBeInstanceOf(
      StaticAssetsError
    );
  });
});

describe("offline static asset fallback", () => {
  it("loads committed fixtures when the API is unavailable", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls, true);

    const shapes = await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, {
      fetchImpl,
      offlineFallback: true,
    });
    const stops = await loadStaticAsset<StopBundleV2>("stops", VERSION_A, {
      fetchImpl,
      offlineFallback: true,
    });

    expect(shapes).toEqual(fixtureShapeBundle);
    expect(stops).toEqual(fixtureStopBundle);
    expect(Object.keys(shapes.routeShapes).length).toBeGreaterThan(0);
    expect(Object.keys(stops.routeStops).length).toBeGreaterThan(0);
  });

  it("serves cached fixture bundles on later calls without hitting the network again", async () => {
    const calls: Call[] = [];
    const fetchImpl = makeFetch(calls, true);

    await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, { fetchImpl, offlineFallback: true });
    const cached = await loadStaticAsset<ShapeBundleV2>("shapes", VERSION_A, {
      fetchImpl,
      offlineFallback: true,
    });

    expect(calls).toHaveLength(1);
    expect(cached).toEqual(fixtureShapeBundle);
  });
});
