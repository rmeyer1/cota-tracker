import { storage } from "../storage";
import { importGtfsDirIntoStorage } from "../gtfs-db-import";
import { downloadGtfsZip } from "../gtfs-loader";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";
import { staticBundles, type StaticBundleStore } from "./store";
import {
  readStoredStaticVersion,
  writeStoredStaticVersion,
  type StoredStaticVersion,
} from "../gtfs-version";
import { createProbeMarkerStore, type ProbeMarkerStore } from "./marker";
import { probeUpstreamGtfs, type UpstreamProbe } from "./upstream";
import { evaluateFreshness } from "./freshness";

export interface StaticBootstrapDeps {
  store: StaticBundleStore;
  loadLocal: () => StaticSnapshot | null;
  readStoredVersion: () => Promise<StoredStaticVersion>;
  writeStoredVersion: (version: string) => Promise<void>;
  hasData: () => Promise<boolean>;
  reimport: () => Promise<void>;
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
  reloadedDb: boolean;
}

export function createBootstrapDeps(
  store: StaticBundleStore = staticBundles,
  upstream = true,
): StaticBootstrapDeps {
  const deps: StaticBootstrapDeps = {
    store,
    loadLocal: () => loadStaticSnapshotFromDir(resolveGtfsDir()),
    readStoredVersion: () => readStoredStaticVersion(),
    writeStoredVersion: (version) => writeStoredStaticVersion(version),
    hasData: () => storage.hasData(),
    reimport: () => importGtfsDirIntoStorage(resolveGtfsDir()),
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

async function hasDbData(deps: StaticBootstrapDeps): Promise<boolean> {
  try {
    return await deps.hasData();
  } catch {
    // DB unreachable or not configured: bundles still serve from local files.
    return false;
  }
}

async function shouldReimport(
  deps: StaticBootstrapDeps,
  stored: StoredStaticVersion,
  localVersion: string,
  refreshed: boolean,
): Promise<boolean> {
  if (!stored.configured) return false;
  if (!refreshed && stored.version === localVersion) return false;
  return hasDbData(deps);
}

async function reimportAndMark(
  deps: StaticBootstrapDeps,
  storedVersion: string | null,
  localVersion: string,
  refreshed: boolean,
): Promise<boolean> {
  try {
    const reason = refreshed
      ? "refreshed from upstream"
      : `DB version ${storedVersion ?? "none"} != ${localVersion}`;
    deps.log?.(`[Static] ${reason}; re-importing GTFS`);
    await deps.reimport();
    await deps.writeStoredVersion(localVersion);
    return true;
  } catch (err) {
    deps.log?.(`[Static] Re-import skipped: ${(err as Error).message}`);
    return false;
  }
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
 * Loads bundles from local GTFS files, refreshes stale local files from the
 * upstream zip, and re-imports Postgres when the feed's staticVersion differs
 * from the marker stored in the DB or local files were refreshed.
 */
export async function bootstrapStaticBundles(
  deps: StaticBootstrapDeps = createBootstrapDeps(),
): Promise<BootstrapResult> {
  try {
    // Wait for the startup GTFS load so bundles pick up freshly downloaded files.
    await deps.waitForInit?.();
  } catch {
    // Startup GTFS load failed; still serve local bundles and compare markers.
  }
  const loaded = await initialLoad(deps);
  if (!loaded) {
    deps.log?.("[Static] No local GTFS shapes/trips files found");
    return { staticVersion: null, reloadedDb: false };
  }
  deps.store.set(loaded);
  deps.log?.(`[Static] Serving static version ${loaded.staticVersion}`);
  const { snapshot: local, refreshed } = await refreshIfStale(deps, loaded);
  if (refreshed) {
    deps.store.set(local);
    deps.log?.(`[Static] Serving static version ${local.staticVersion}`);
  }

  const stored = await deps.readStoredVersion();
  if (!(await shouldReimport(deps, stored, local.staticVersion, refreshed))) {
    return { staticVersion: local.staticVersion, reloadedDb: false };
  }
  const reloadedDb = await reimportAndMark(deps, stored.version, local.staticVersion, refreshed);
  return { staticVersion: local.staticVersion, reloadedDb };
}
