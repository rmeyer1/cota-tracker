import path from "node:path";

export const GTFS_URL = "https://www.cota.com/data/cota.gtfs.zip";

/** Honors GTFS_DATA_DIR (Render disk) and falls back to ./gtfs-data. */
export function resolveGtfsDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.GTFS_DATA_DIR?.trim() || path.join(process.cwd(), "gtfs-data");
}
