import { Pool, type PoolConfig } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

export const DEFAULT_CONNECT_TIMEOUT_MS = 1000;
export const DEFAULT_QUERY_TIMEOUT_MS = 1500;
export const DEFAULT_RESPONSE_TIMEOUT_MS = 1800;
const DEFAULT_POOL_MAX = 10;
const DEFAULT_SSL_MODE = "no-verify";
const DEFAULT_RETRY_AFTER_SECONDS = "5";

export interface DbConfig {
  connectionString: string;
  connectTimeoutMs: number;
  queryTimeoutMs: number;
  poolMax: number;
}

export type Database = NodePgDatabase<typeof schema>;

export interface DbHandles {
  pool: Pool;
  db: Database;
}

export type DbErrorCode =
  | "DB_NOT_CONFIGURED"
  | "DB_CONNECTION_ERROR"
  | "DB_CONNECT_TIMEOUT"
  | "DB_QUERY_TIMEOUT"
  | "DB_POOL_TIMEOUT";

export class DbUnavailableError extends Error {
  readonly code: DbErrorCode;
  readonly retryAfterSeconds = DEFAULT_RETRY_AFTER_SECONDS;

  constructor(code: DbErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "DbUnavailableError";
    this.code = code;
  }
}

const UNAVAILABLE_PG_CODES = new Set([
  "ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT",
  "EHOSTUNREACH", "ENETUNREACH", "EPIPE", "57P01", "57P02", "57P03",
  "53300", "3D000", "28P01", "28000",
]);

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/** Add sslmode only when the URL does not carry one so Supabase-style hosts work. */
export function resolveConnectionString(raw: string): string {
  if (/[?&]sslmode=/.test(raw)) return raw;
  return raw.includes("?")
    ? `${raw}&sslmode=${DEFAULT_SSL_MODE}`
    : `${raw}?sslmode=${DEFAULT_SSL_MODE}`;
}

export function loadDbConfig(env: NodeJS.ProcessEnv = process.env): DbConfig | null {
  const raw = env.DATABASE_URL;
  if (!raw) return null;
  return {
    connectionString: resolveConnectionString(raw),
    connectTimeoutMs: positiveInt(env.PG_CONNECT_TIMEOUT_MS, DEFAULT_CONNECT_TIMEOUT_MS),
    queryTimeoutMs: positiveInt(env.PG_QUERY_TIMEOUT_MS, DEFAULT_QUERY_TIMEOUT_MS),
    poolMax: positiveInt(env.PG_POOL_MAX, DEFAULT_POOL_MAX),
  };
}

export function responseTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  return positiveInt(env.DB_RESPONSE_TIMEOUT_MS, DEFAULT_RESPONSE_TIMEOUT_MS);
}

export function buildPoolConfig(config: DbConfig): PoolConfig {
  return {
    connectionString: config.connectionString,
    connectionTimeoutMillis: config.connectTimeoutMs,
    query_timeout: config.queryTimeoutMs,
    statement_timeout: config.queryTimeoutMs,
    idleTimeoutMillis: 30_000,
    max: config.poolMax,
    allowExitOnIdle: true,
  };
}

const TIMEOUT_RULES: Array<{ pattern: RegExp; code: DbErrorCode }> = [
  { pattern: /query read timeout|query timed out/i, code: "DB_QUERY_TIMEOUT" },
  { pattern: /connection timeout|timeout expired/i, code: "DB_CONNECT_TIMEOUT" },
  { pattern: /timeout exceeded when trying to connect/i, code: "DB_POOL_TIMEOUT" },
];

const CONNECTION_ERROR_PATTERN =
  /Connection terminated|getaddrinfo|Invalid URL|authentication failed/i;

function isConnectionFailure(code: string, message: string): boolean {
  if (UNAVAILABLE_PG_CODES.has(code) || /^(08|53)/.test(code)) return true;
  return CONNECTION_ERROR_PATTERN.test(message);
}

/**
 * Map driver/network failures to DbUnavailableError so handlers return a fast
 * structured 503. SQL errors (bad query, missing table) propagate unchanged.
 */
export function classifyDbError(err: unknown): Error {
  if (err instanceof DbUnavailableError) return err;
  const info = err as { code?: string; message?: string } | null;
  const message = info?.message ?? String(err);
  const code = info?.code ?? "";
  const timeoutRule = TIMEOUT_RULES.find((rule) => rule.pattern.test(message));
  if (timeoutRule) {
    return new DbUnavailableError(timeoutRule.code, message, err);
  }
  if (isConnectionFailure(code, message)) {
    return new DbUnavailableError("DB_CONNECTION_ERROR", message, err);
  }
  return err instanceof Error ? err : new Error(message);
}

export function isDbUnavailableError(err: unknown): err is DbUnavailableError {
  return err instanceof DbUnavailableError;
}

/** JSON body for structured 503 responses. Never includes connection details. */
export function dbUnavailableBody(err: unknown): { error: string; code: string } {
  const mapped = classifyDbError(err);
  return {
    error: "Database unavailable",
    code: isDbUnavailableError(mapped) ? mapped.code : "DB_CONNECTION_ERROR",
  };
}

/** Bounds a promise with a hard deadline, rejecting with DB_QUERY_TIMEOUT. */
export async function withQueryDeadline<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new DbUnavailableError("DB_QUERY_TIMEOUT", `Query timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
    timer.unref?.();
  });
  const mapped = promise.then(
    (value) => value,
    (err) => {
      throw classifyDbError(err);
    },
  );
  try {
    return await Promise.race([mapped, deadline]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Creates a pool whose query() has a hard application-level deadline on top of
 * pg's connectionTimeoutMillis/query_timeout, and classifies driver failures.
 */
export function createGuardedPool(
  config: PoolConfig,
  queryTimeoutMs: number,
  configured = true,
): Pool {
  const pool = new Pool(config);
  // Idle client errors (dropped connections) must be handled or Node exits.
  pool.on("error", (err) => {
    console.error("[DB] Idle pool client error:", err.message);
  });
  if (!configured) {
    (pool as any).query = () =>
      Promise.reject(new DbUnavailableError("DB_NOT_CONFIGURED", "DATABASE_URL is not configured"));
    return pool;
  }
  const originalQuery = pool.query.bind(pool) as (...args: any[]) => any;
  (pool as any).query = (...args: any[]) => {
    const result = originalQuery(...args);
    if (result && typeof result.then === "function") {
      return withQueryDeadline(result, queryTimeoutMs);
    }
    return result;
  };
  return pool;
}

/**
 * Creates the pool + drizzle wrapper. With no config a pool is still created
 * but storage guards on configuration before issuing any query.
 */
export function createDb(config: DbConfig | null): DbHandles {
  const effective: DbConfig =
    config ?? {
      connectionString: "",
      connectTimeoutMs: DEFAULT_CONNECT_TIMEOUT_MS,
      queryTimeoutMs: DEFAULT_QUERY_TIMEOUT_MS,
      poolMax: 1,
    };
  const pool = createGuardedPool(
    buildPoolConfig(effective),
    effective.queryTimeoutMs,
    config !== null,
  );
  return { pool, db: drizzle(pool, { schema }) };
}
