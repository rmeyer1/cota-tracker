import {
  shapeBundleV2Schema,
  stopBundleV2Schema,
  type ShapeBundleV2,
  type StopBundleV2,
} from "@shared/contract";
import { apiUrl } from "@/lib/queryClient";

export type StaticAssetKind = "shapes" | "stops";

type StaticBundle = ShapeBundleV2 | StopBundleV2;
type StaticAssetMap = {
  shapes: Map<string, ShapeBundleV2>;
  stops: Map<string, StopBundleV2>;
};

const cache: StaticAssetMap = {
  shapes: new Map(),
  stops: new Map(),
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
  let response = await fetchImpl(apiUrl(`/api/v2/static/${kind}${query}`));
  if (response.status === 404 && version) {
    response = await fetchImpl(apiUrl(`/api/v2/static/${kind}`));
  }
  if (!response.ok) throw new StaticAssetsError(`static ${kind} ${response.status}`);
  return response.json();
}

function parseAsset(kind: StaticAssetKind, payload: unknown): StaticBundle {
  return kind === "shapes"
    ? shapeBundleV2Schema.parse(payload)
    : stopBundleV2Schema.parse(payload);
}

function cached(kind: StaticAssetKind, version: string): StaticBundle | undefined {
  return kind === "shapes" ? cache.shapes.get(version) : cache.stops.get(version);
}

function store(kind: StaticAssetKind, key: string, bundle: StaticBundle): void {
  if (kind === "shapes") {
    cache.shapes.set(key, bundle as ShapeBundleV2);
    cache.shapes.set(bundle.staticVersion, bundle as ShapeBundleV2);
  } else {
    cache.stops.set(key, bundle as StopBundleV2);
    cache.stops.set(bundle.staticVersion, bundle as StopBundleV2);
  }
}

async function loadFixture(kind: StaticAssetKind): Promise<StaticBundle> {
  const fixture = await import("./fixtureStatic");
  return kind === "shapes" ? fixture.fixtureShapeBundle : fixture.fixtureStopBundle;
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
  inFlight.clear();
}
