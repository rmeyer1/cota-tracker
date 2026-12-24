import { storage } from "../storage";
import { importGtfsDirIntoStorage } from "../gtfs-db-import";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";
import { staticBundles, type StaticBundleStore } from "./store";
import { readStoredStaticVersion, writeStoredStaticVersion, type StoredStaticVersion } from "../gtfs-version";

export interface StaticBootstrapDeps {
  store: StaticBundleStore;
  loadLocal: () => StaticSnapshot | null;
  readStoredVersion: () => Promise<StoredStaticVersion>;
  writeStoredVersion: (version: string) => Promise<void>;
  hasData: () => Promise<boolean>;
  reimport: () => Promise<void>;
  waitForInit?: () => Promise<unknown>;
  log?: (message: string) => void;
}

export interface BootstrapResult {
  staticVersion: string | null;
  reloadedDb: boolean;
}

export function createBootstrapDeps(store: StaticBundleStore = staticBundles): StaticBootstrapDeps {
  return {
    store,
    loadLocal: () => loadStaticSnapshotFromDir(resolveGtfsDir()),
    readStoredVersion: () => readStoredStaticVersion(),
    writeStoredVersion: (version) => writeStoredStaticVersion(version),
    hasData: () => storage.hasData(),
    reimport: () => importGtfsDirIntoStorage(resolveGtfsDir()),
    log: (message) => console.log(message),
  };
}

async function shouldReimport(
  deps: StaticBootstrapDeps,
  stored: StoredStaticVersion,
  localVersion: string,
): Promise<boolean> {
  if (!stored.configured || stored.version === localVersion) return false;
  try {
    return await deps.hasData();
  } catch {
    // DB unreachable or not configured: bundles still serve from local files.
    return false;
  }
}

async function reimportAndMark(
  deps: StaticBootstrapDeps,
  storedVersion: string | null,
  localVersion: string,
): Promise<boolean> {
  try {
    deps.log?.(
      `[Static] DB version ${storedVersion ?? "none"} != ${localVersion}; re-importing GTFS`,
    );
    await deps.reimport();
    await deps.writeStoredVersion(localVersion);
    return true;
  } catch (err) {
    deps.log?.(`[Static] Re-import skipped: ${(err as Error).message}`);
    return false;
  }
}

/**
 * Loads bundles from local GTFS files and re-imports Postgres tables when the
 * feed's staticVersion differs from the marker stored in the DB, so a new
 * static feed is picked up on startup without manually clearing the DB.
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
  const local = deps.loadLocal();
  if (!local) {
    deps.log?.("[Static] No local GTFS shapes/trips files found");
    return { staticVersion: null, reloadedDb: false };
  }
  deps.store.set(local);
  deps.log?.(`[Static] Serving static version ${local.staticVersion}`);

  const stored = await deps.readStoredVersion();
  if (!(await shouldReimport(deps, stored, local.staticVersion))) {
    return { staticVersion: local.staticVersion, reloadedDb: false };
  }
  const reloadedDb = await reimportAndMark(deps, stored.version, local.staticVersion);
  return { staticVersion: local.staticVersion, reloadedDb };
}
