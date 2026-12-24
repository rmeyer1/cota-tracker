import type { Pool } from "pg";
import { classifyDbError, isDbUnavailableError, withQueryDeadline } from "./db";

export interface DbHealth {
  ok: boolean;
  latencyMs?: number;
  postgis?: string | null;
  code?: string;
  error?: string;
}

const HEALTH_TIMEOUT_MS = 1700;

/**
 * Probes Postgres connectivity and PostGIS extension availability. Failures are
 * reported instead of thrown so /api/status can always answer promptly.
 */
export async function dbHealthCheck(
  pool: Pick<Pool, "query">,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<DbHealth> {
  const started = Date.now();
  try {
    const result = await withQueryDeadline(
      pool.query(
        "SELECT 1 AS ok, (SELECT extversion FROM pg_extension WHERE extname = 'postgis') AS postgis",
      ) as Promise<{ rows: any[] }>,
      timeoutMs,
    );
    const row = result?.rows?.[0];
    return {
      ok: Number(row?.ok) === 1,
      latencyMs: Date.now() - started,
      postgis: row?.postgis ?? null,
    };
  } catch (err) {
    const mapped = classifyDbError(err);
    console.error(`[Health] Database check failed: ${mapped.message}`);
    return {
      ok: false,
      latencyMs: Date.now() - started,
      code: isDbUnavailableError(mapped) ? mapped.code : "DB_ERROR",
      error: isDbUnavailableError(mapped) ? "Database unavailable" : mapped.message,
    };
  }
}
