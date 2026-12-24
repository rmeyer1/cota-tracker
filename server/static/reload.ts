import { downloadGtfsZip } from "../gtfs-loader";
import { importGtfsDirIntoStorage } from "../gtfs-db-import";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";

/**
 * Downloads + extracts the upstream GTFS zip, rebuilds bundles from the new
 * files and re-imports Postgres. A DB failure is logged and non-fatal because
 * the v2 static bundles are served from the rebuilt snapshot.
 */
export async function reloadStaticFromUpstream(
  dir: string = resolveGtfsDir(),
): Promise<StaticSnapshot | null> {
  await downloadGtfsZip(dir);
  const snapshot = loadStaticSnapshotFromDir(dir);
  if (!snapshot) return null;
  try {
    await importGtfsDirIntoStorage(dir);
  } catch (err) {
    console.warn(`[Static] GTFS DB re-import failed: ${(err as Error).message}`);
  }
  return snapshot;
}
