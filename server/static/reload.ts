import { downloadGtfsZip } from "../gtfs-loader";
import { importGtfsDirIntoStorage } from "../gtfs-db-import";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";

export interface ReloadDeps {
  download: (dir: string) => Promise<void>;
  loadSnapshot: (dir: string) => StaticSnapshot | null;
  reimport: (dir: string) => Promise<void>;
  log?: (message: string) => void;
}

function defaultDeps(): ReloadDeps {
  return {
    download: (dir) => downloadGtfsZip(dir),
    loadSnapshot: (dir) => loadStaticSnapshotFromDir(dir),
    reimport: (dir) => importGtfsDirIntoStorage(dir),
    log: (message) => console.warn(message),
  };
}

/**
 * Downloads + extracts the upstream GTFS zip and rebuilds bundles from the new
 * files. The Postgres re-import runs in the background because a full table
 * reload is much slower than swapping the in-memory bundle; failures are logged
 * and non-fatal because the v1/v2 static endpoints serve from the snapshot.
 */
export async function reloadStaticFromUpstream(
  dir: string = resolveGtfsDir(),
  deps: ReloadDeps = defaultDeps(),
): Promise<StaticSnapshot | null> {
  await deps.download(dir);
  const snapshot = deps.loadSnapshot(dir);
  if (!snapshot) return null;
  void deps.reimport(dir).catch((err) => {
    deps.log?.(`[Static] GTFS DB re-import failed: ${(err as Error).message}`);
  });
  return snapshot;
}
