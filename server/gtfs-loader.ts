import * as fs from "node:fs";
import * as path from "node:path";
import AdmZip from "adm-zip";
import { importGtfsDirIntoStorage } from "./gtfs-db-import";
import { writeStoredStaticVersion } from "./gtfs-version";
import { loadStaticSnapshotFromDir } from "./static/snapshot";
import { GTFS_URL, resolveGtfsDir } from "./static/paths";

export { GTFS_URL, resolveGtfsDir };

/** Downloads the COTA GTFS zip into dataDir and extracts it in place. */
export async function downloadGtfsZip(
  dataDir: string = resolveGtfsDir(),
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  console.log("[GTFS] Downloading GTFS zip from COTA...");
  const response = await fetchImpl(GTFS_URL);
  if (!response.ok) {
    throw new Error(`Failed to download GTFS: ${response.status} ${response.statusText}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const zipPath = path.join(dataDir, "cota.gtfs.zip");
  fs.writeFileSync(zipPath, buffer);
  console.log(`[GTFS] Downloaded ${(buffer.length / 1024 / 1024).toFixed(1)} MB`);
  new AdmZip(zipPath).extractAllTo(dataDir, true);
  console.log("[GTFS] Extracted zip");
}

export async function downloadAndLoadGtfs(): Promise<void> {
  const dataDir = resolveGtfsDir();
  await downloadGtfsZip(dataDir);
  await importGtfsDirIntoStorage(dataDir);
  const snapshot = loadStaticSnapshotFromDir(dataDir);
  if (snapshot) await writeStoredStaticVersion(snapshot.staticVersion);
}
