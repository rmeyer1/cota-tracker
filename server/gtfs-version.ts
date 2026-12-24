import { pool } from "./storage";

export const STATIC_VERSION_KEY = "staticVersion";

export interface Queryable {
  query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;
}

export interface StoredStaticVersion {
  configured: boolean;
  version: string | null;
}

function isUnconfigured(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === "DB_NOT_CONFIGURED" || code === "42P01";
}

/** Reads the persisted GTFS staticVersion marker; tolerates unconfigured or missing tables. */
export async function readStoredStaticVersion(
  db: Queryable = pool,
): Promise<StoredStaticVersion> {
  try {
    const result = await db.query(
      "SELECT value FROM gtfs_meta WHERE key = $1",
      [STATIC_VERSION_KEY],
    );
    const row = (result.rows ?? [])[0];
    return { configured: true, version: row?.value ?? null };
  } catch (err) {
    if (isUnconfigured(err)) return { configured: false, version: null };
    console.warn("[GTFS] Failed to read staticVersion marker:", (err as Error).message);
    return { configured: false, version: null };
  }
}

/** Upserts the GTFS staticVersion marker, creating gtfs_meta first if needed. */
export async function writeStoredStaticVersion(
  version: string,
  db: Queryable = pool,
): Promise<void> {
  try {
    await db.query(
      'CREATE TABLE IF NOT EXISTS gtfs_meta (key text PRIMARY KEY NOT NULL, value text NOT NULL)',
    );
    await db.query(
      `INSERT INTO gtfs_meta (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [STATIC_VERSION_KEY, version],
    );
  } catch (err) {
    console.warn("[GTFS] Failed to persist staticVersion marker:", (err as Error).message);
  }
}
