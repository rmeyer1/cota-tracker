import {
  shapeBundleV2Schema,
  stopBundleV2Schema,
  tripBundleV2Schema,
  type ShapeBundleV2,
  type StopBundleV2,
  type TripBundleV2,
} from "@shared/contract";
import { apiUrl } from "@/lib/queryClient";

export type StaticAssetKind = "shapes" | "stops" | "trips";

type StaticBundle = ShapeBundleV2 | StopBundleV2 | TripBundleV2;
type StaticAssetMap = {
  shapes: Map<string, ShapeBundleV2>;
  stops: Map<string, StopBundleV2>;
  trips: Map<string, TripBundleV2>;
};

const cache: StaticAssetMap = {
  shapes: new Map(),
  stops: new Map(),
  trips: new Map(),
};
const inFlight = new Map<string, Promise<unknown>>();

export interface LoadStaticOptions {
  fetchImpl?: typeof fetch;
  /** When true, a failed/offline fetch falls back to the committed fixture. */
  offlineFallback?: boolean;
}

export class StaticAssetsError extends Error {}

async function requestAsset(
  kind: StaticAssetKind,
  version: string | null,
  fetchImpl: typeof fetch
): Promise<unknown> {
  const query = version ? `?version=${encodeURIComponent(version)}` : "";
  const response = await fetchImpl(apiUrl(`/api/v2/static/${kind}${query}`));
  if (!response.ok) throw new StaticAssetsError(`static ${kind} ${response.status}`);
  return response.json();
}

function parseAsset(kind: StaticAssetKind, payload: unknown): StaticBundle {
  if (kind === "shapes") return shapeBundleV2Schema.parse(payload);
  if (kind === "trips") return tripBundleV2Schema.parse(payload);
  return stopBundleV2Schema.parse(payload);
}

function cached(kind: StaticAssetKind, version: string): StaticBundle | undefined {
  if (kind === "shapes") return cache.shapes.get(version);
  if (kind === "trips") return cache.trips.get(version);
  return cache.stops.get(version);
}

function store(kind: StaticAssetKind, key: string, bundle: StaticBundle): void {
  if (kind === "shapes") {
    const shapes = bundle as ShapeBundleV2;
    cache.shapes.set(key, shapes);
    cache.shapes.set(shapes.staticVersion, shapes);
    return;
  }
  if (kind === "trips") {
    const trips = bundle as TripBundleV2;
    cache.trips.set(key, trips);
    cache.trips.set(trips.staticVersion, trips);
    return;
  }
  const stops = bundle as StopBundleV2;
  cache.stops.set(key, stops);
  cache.stops.set(stops.staticVersion, stops);
}

async function loadFixture(kind: StaticAssetKind): Promise<StaticBundle> {
  const fixture = await import("./fixtureStatic");
  if (kind === "shapes") return fixture.fixtureShapeBundle;
  if (kind === "trips") return fixture.fixtureTripBundle;
  return fixture.fixtureStopBundle;
}

/**
 * Loads an immutable static asset bundle once per staticVersion and caches it
 * in memory, so switching routes with the same version never refetches.
 */
export async function loadStaticAsset<T extends StaticBundle>(
  kind: StaticAssetKind,
  version: string | null,
  options: LoadStaticOptions = {}
): Promise<T> {
  const requestKey = version ?? "current";
  const known = cached(kind, requestKey);
  if (known) return known as T;

  const key = `${kind}:${requestKey}`;
  const pending = inFlight.get(key);
  if (pending) return (await pending) as T;

  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const request = (async () => {
    try {
      const payload = await requestAsset(kind, version, fetchImpl);
      const parsed = parseAsset(kind, payload);
      store(kind, requestKey, parsed);
      return parsed;
    } catch (error) {
      if (!options.offlineFallback) throw error;
      const fallback = await loadFixture(kind);
      store(kind, requestKey, fallback);
      return fallback;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, request);
  return request as Promise<T>;
}

export function clearStaticAssetCache(): void {
  cache.shapes.clear();
  cache.stops.clear();
  cache.trips.clear();
  inFlight.clear();
}
