import { downloadGtfsZip } from "../gtfs-loader";
import { resolveGtfsDir } from "./paths";
import { loadStaticSnapshotFromDir, type StaticSnapshot } from "./snapshot";

export interface ReloadDeps {
  download: (dir: string) => Promise<void>;
  loadSnapshot: (dir: string) => StaticSnapshot | null;
  log?: (message: string) => void;
}

function defaultDeps(): ReloadDeps {
  return {
    download: (dir) => downloadGtfsZip(dir),
    loadSnapshot: (dir) => loadStaticSnapshotFromDir(dir),
    log: (message) => console.warn(message),
  };
}

/**
 * Downloads + extracts the upstream GTFS zip and rebuilds the in-memory static
 * bundle from the new files. Failures propagate so the refresher keeps serving
 * the previous bundle.
 */
export async function reloadStaticFromUpstream(
  dir: string = resolveGtfsDir(),
  deps: ReloadDeps = defaultDeps(),
): Promise<StaticSnapshot | null> {
  await deps.download(dir);
  return deps.loadSnapshot(dir);
}
