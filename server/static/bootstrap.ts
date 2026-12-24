import { downloadGtfsZip } from "../gtfs-loader";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";
import { staticBundles, type StaticBundleStore } from "./store";
import { createProbeMarkerStore, type ProbeMarkerStore } from "./marker";
import { probeUpstreamGtfs, type UpstreamProbe } from "./upstream";
import { evaluateFreshness } from "./freshness";

export interface StaticBootstrapDeps {
  store: StaticBundleStore;
  loadLocal: () => StaticSnapshot | null;
  waitForInit?: () => Promise<unknown>;
  log?: (message: string) => void;
  /** Freshness hooks; omitted in unit tests to serve local files as-is. */
  probe?: (previous: UpstreamProbe | null) => Promise<UpstreamProbe>;
  markers?: ProbeMarkerStore;
  download?: () => Promise<void>;
  now?: () => number;
}

export interface BootstrapResult {
  staticVersion: string | null;
  refreshed: boolean;
}

export function createBootstrapDeps(
  store: StaticBundleStore = staticBundles,
  upstream = true,
): StaticBootstrapDeps {
  const deps: StaticBootstrapDeps = {
    store,
    loadLocal: () => loadStaticSnapshotFromDir(resolveGtfsDir()),
    log: (message) => console.log(message),
  };
  if (!upstream) return deps;
  return {
    ...deps,
    probe: (previous) => probeUpstreamGtfs(previous),
    markers: createProbeMarkerStore(),
    download: () => downloadGtfsZip(resolveGtfsDir()),
    now: () => Date.now(),
  };
}

async function probeUpstream(
  deps: StaticBootstrapDeps,
  marker: UpstreamProbe | null,
): Promise<UpstreamProbe | null> {
  try {
    return await deps.probe!(marker);
  } catch (err) {
    deps.log?.(`[Static] Upstream probe failed: ${(err as Error).message}`);
    return null;
  }
}

async function downloadRefreshed(
  deps: StaticBootstrapDeps,
  upstream: UpstreamProbe | null,
  previous: StaticSnapshot | null,
): Promise<StaticSnapshot | null> {
  if (!deps.download) return null;
  deps.log?.("[Static] Downloading upstream GTFS feed");
  try {
    await deps.download();
  } catch (err) {
    deps.log?.(`[Static] Upstream download failed: ${(err as Error).message}`);
    return null;
  }
  const reloaded = deps.loadLocal();
  if (!reloaded) return null;
  if (upstream) await deps.markers?.write(upstream);
  const from = previous ? previous.staticVersion : "none";
  deps.log?.(`[Static] Loaded static version ${reloaded.staticVersion} (was ${from})`);
  return reloaded;
}

interface StalenessOutcome {
  snapshot: StaticSnapshot;
  refreshed: boolean;
}

interface FreshnessCheck {
  marker: UpstreamProbe | null;
  upstream: UpstreamProbe | null;
  needsRefresh: boolean;
}

async function checkFreshness(
  deps: StaticBootstrapDeps,
  local: StaticSnapshot,
): Promise<FreshnessCheck> {
  const marker = (await deps.markers?.read()) ?? null;
  const upstream = await probeUpstream(deps, marker);
  if (!upstream || !deps.probe) return { marker, upstream, needsRefresh: false };
  const verdict = evaluateFreshness({
    marker,
    upstream,
    feedDates: local.feedDates ?? { feedStartDate: null, feedEndDate: null },
    nowMs: deps.now?.() ?? Date.now(),
  });
  return { marker, upstream, needsRefresh: verdict.needsRefresh };
}

async function refreshIfStale(
  deps: StaticBootstrapDeps,
  local: StaticSnapshot,
): Promise<StalenessOutcome> {
  const unchanged: StalenessOutcome = { snapshot: local, refreshed: false };
  if (!deps.probe) return unchanged;
  const check = await checkFreshness(deps, local);
  if (!check.upstream) return unchanged;
  if (!check.needsRefresh) {
    if (!check.marker) await deps.markers?.write(check.upstream);
    return unchanged;
  }
  const refreshed = await downloadRefreshed(deps, check.upstream, local);
  return refreshed ? { snapshot: refreshed, refreshed: true } : unchanged;
}

/** Loads local files, or downloads the upstream zip when the data dir is empty. */
async function initialLoad(deps: StaticBootstrapDeps): Promise<StaticSnapshot | null> {
  const loaded = deps.loadLocal();
  if (loaded || !deps.probe) return loaded;
  const marker = (await deps.markers?.read()) ?? null;
  const upstream = await probeUpstream(deps, marker);
  deps.log?.("[Static] No local GTFS files; downloading upstream feed");
  return downloadRefreshed(deps, upstream, null);
}

/**
 * Loads bundles from local GTFS files and refreshes stale local files from the
 * upstream zip. All static reads are served from these in-memory bundles; no
 * database import or version marker is involved.
 */
export async function bootstrapStaticBundles(
  deps: StaticBootstrapDeps = createBootstrapDeps(),
): Promise<BootstrapResult> {
  try {
    await deps.waitForInit?.();
  } catch {
    // Startup polling failed to start; local bundles can still be served.
  }
  const loaded = await initialLoad(deps);
  if (!loaded) {
    deps.log?.("[Static] No local GTFS shapes/trips files found");
    return { staticVersion: null, refreshed: false };
  }
  deps.store.set(loaded);
  deps.log?.(`[Static] Serving static version ${loaded.staticVersion}`);
  const { snapshot: local, refreshed } = await refreshIfStale(deps, loaded);
  if (refreshed) {
    deps.store.set(local);
    deps.log?.(`[Static] Serving static version ${local.staticVersion}`);
  }
  return { staticVersion: local.staticVersion, refreshed };
}
