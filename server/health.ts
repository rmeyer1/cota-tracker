import { classifyDbError, isDbUnavailableError, withQueryDeadline } from "./db";

export interface DbHealth {
  ok: boolean;
  latencyMs?: number;
  postgis?: string | null;
  code?: string;
  error?: string;
}

export interface DbProbe {
  query(sql: string): Promise<{ rows: Array<{ ok?: unknown; postgis?: unknown }> }>;
}

export interface RedisPingable {
  ping(): Promise<unknown>;
}

export interface RedisProbe {
  configured: boolean;
  client: RedisPingable | null;
}

export interface RedisHealth {
  ok: boolean;
  configured: boolean;
  latency?: number;
  error?: string;
}

const HEALTH_TIMEOUT_MS = 1700;
const REDIS_PING_TIMEOUT_MS = 1000;

/**
 * Probes Postgres connectivity and PostGIS extension availability. Failures are
 * reported instead of thrown so /api/status can always answer promptly.
 */
export async function dbHealthCheck(
  pool: DbProbe,
  timeoutMs: number = HEALTH_TIMEOUT_MS,
): Promise<DbHealth> {
  const started = Date.now();
  try {
    const result = await withQueryDeadline(
      pool.query(
        "SELECT 1 AS ok, (SELECT extversion FROM pg_extension WHERE extname = 'postgis') AS postgis",
      ),
      timeoutMs,
    );
    const row = result?.rows?.[0];
    return {
      ok: Number(row?.ok) === 1,
      latencyMs: Date.now() - started,
      postgis: row?.postgis == null ? null : String(row.postgis),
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

/** Pings Redis with a hard timeout so a stalled Redis cannot hang /api/status. */
export async function redisHealthCheck(
  probe: RedisProbe,
  timeoutMs: number = REDIS_PING_TIMEOUT_MS,
): Promise<RedisHealth> {
  if (!probe.configured) {
    return { ok: false, configured: false, error: "REDIS_URL not configured" };
  }
  if (!probe.client) {
    return { ok: false, configured: true, error: "Redis not connected" };
  }
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      probe.client.ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis ping timeout")), timeoutMs);
        timer.unref?.();
      }),
    ]);
    return { ok: true, configured: true, latency: Date.now() - started };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, configured: true, error: message };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
