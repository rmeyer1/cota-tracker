import { downloadGtfsZip } from "../gtfs-loader";
import { importGtfsDirIntoStorage } from "../gtfs-db-import";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";

/**
 * Downloads + extracts the upstream GTFS zip and rebuilds bundles from the new
 * files. The Postgres re-import runs in the background because a full table
 * reload is much slower than swapping the in-memory bundle; failures are logged
 * and non-fatal because the v2 static bundles are served from the snapshot.
 */
export async function reloadStaticFromUpstream(
  dir: string = resolveGtfsDir(),
): Promise<StaticSnapshot | null> {
  await downloadGtfsZip(dir);
  const snapshot = loadStaticSnapshotFromDir(dir);
  if (!snapshot) return null;
  void importGtfsDirIntoStorage(dir).catch((err) => {
    console.warn(`[Static] GTFS DB re-import failed: ${(err as Error).message}`);
  });
  return snapshot;
}
