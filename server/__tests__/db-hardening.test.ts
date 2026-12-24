import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import {
  buildPoolConfig,
  classifyDbError,
  createGuardedPool,
  createDb,
  DbUnavailableError,
  dbUnavailableBody,
  isDbUnavailableError,
  loadDbConfig,
  resolveConnectionString,
  withQueryDeadline,
} from "../db";
import { dbHealthCheck } from "../health";
import {
  apiErrorHandler,
  apiResponseTimeout,
  requestLogger,
} from "../http-guard";

function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

test("resolveConnectionString adds sslmode only when absent", () => {
  assert.equal(
    resolveConnectionString("postgresql://u:p@host:5432/db"),
    "postgresql://u:p@host:5432/db?sslmode=no-verify",
  );
  assert.equal(
    resolveConnectionString("postgresql://u:p@host:5432/db?x=1"),
    "postgresql://u:p@host:5432/db?x=1&sslmode=no-verify",
  );
  assert.equal(
    resolveConnectionString("postgresql://u:p@host:5432/db?sslmode=require"),
    "postgresql://u:p@host:5432/db?sslmode=require",
  );
});

test("loadDbConfig defaults and env overrides", () => {
  assert.equal(loadDbConfig({}), null);
  const cfg = loadDbConfig({ DATABASE_URL: "postgresql://u:p@host/db" });
  assert.ok(cfg);
  assert.equal(cfg.connectTimeoutMs, 1000);
  assert.equal(cfg.queryTimeoutMs, 1500);
  assert.equal(cfg.poolMax, 10);

  const custom = loadDbConfig({
    DATABASE_URL: "postgresql://u:p@host/db",
    PG_CONNECT_TIMEOUT_MS: "750",
    PG_QUERY_TIMEOUT_MS: "900",
    PG_POOL_MAX: "4",
  });
  assert.equal(custom?.connectTimeoutMs, 750);
  assert.equal(custom?.queryTimeoutMs, 900);
  assert.equal(custom?.poolMax, 4);
});

test("buildPoolConfig sets explicit connect and query timeouts", () => {
  const cfg = loadDbConfig({ DATABASE_URL: "postgresql://u:p@host/db" })!;
  const poolConfig = buildPoolConfig(cfg);
  assert.equal(poolConfig.connectionTimeoutMillis, 1000);
  assert.equal(poolConfig.query_timeout, 1500);
  assert.equal(poolConfig.statement_timeout, 1500);
  assert.equal(poolConfig.allowExitOnIdle, true);
});

test("classifyDbError maps connectivity and timeout failures", () => {
  const refused = classifyDbError({ code: "ECONNREFUSED", message: "connect ECONNREFUSED" });
  assert.ok(isDbUnavailableError(refused));
  assert.equal(refused.code, "DB_CONNECTION_ERROR");

  const timeout = classifyDbError(new Error("Query read timeout"));
  assert.ok(isDbUnavailableError(timeout));
  assert.equal(timeout.code, "DB_QUERY_TIMEOUT");

  const connectTimeout = classifyDbError(new Error("Connection terminated due to connection timeout"));
  assert.ok(isDbUnavailableError(connectTimeout));
  assert.equal(connectTimeout.code, "DB_CONNECT_TIMEOUT");

  const poolTimeout = classifyDbError(new Error("timeout exceeded when trying to connect"));
  assert.ok(isDbUnavailableError(poolTimeout));
  assert.equal(poolTimeout.code, "DB_POOL_TIMEOUT");

  const sqlError = classifyDbError(new Error('relation "routes" does not exist'));
  assert.equal(isDbUnavailableError(sqlError), false);

  const syntax = classifyDbError(new Error("syntax error at or near"));
  assert.equal(isDbUnavailableError(syntax), false);
  assert.equal(syntax.message, "syntax error at or near");
});

test("withQueryDeadline rejects slow queries with DB_QUERY_TIMEOUT", async () => {
  const started = Date.now();
  const never = new Promise((resolve) => setTimeout(resolve, 1000));
  await assert.rejects(
    withQueryDeadline(never, 50),
    (err: unknown) => isDbUnavailableError(err) && err.code === "DB_QUERY_TIMEOUT",
  );
  assert.ok(Date.now() - started < 400, "deadline should fire promptly");
});

test("createGuardedPool without DATABASE_URL fails fast with DB_NOT_CONFIGURED", async () => {
  const { pool } = createDb(null);
  const started = Date.now();
  await assert.rejects(
    pool.query("select 1"),
    (err: unknown) => isDbUnavailableError(err) && err.code === "DB_NOT_CONFIGURED",
  );
  assert.ok(Date.now() - started < 200);
  await pool.end();
});

test("createGuardedPool against unreachable Postgres rejects fast as 503-able error", async () => {
  const pool = createGuardedPool(
    {
      connectionString: "postgresql://u:p@127.0.0.1:1/db?sslmode=disable",
      connectionTimeoutMillis: 500,
      query_timeout: 500,
    },
    500,
  );
  const started = Date.now();
  await assert.rejects(
    pool.query("select 1"),
    (err: unknown) => isDbUnavailableError(err) && err.code === "DB_CONNECTION_ERROR",
  );
  assert.ok(Date.now() - started < 2000, "unreachable DB must fail within 2s");
  await pool.end();
});

test("DB-backed endpoint returns fast structured 503 JSON when Postgres is unreachable", async () => {
  const pool = createGuardedPool(
    {
      connectionString: "postgresql://u:p@127.0.0.1:1/db?sslmode=disable",
      connectionTimeoutMillis: 500,
      query_timeout: 500,
    },
    500,
  );
  const app = express();
  app.use("/api", apiResponseTimeout(1500));
  app.get("/api/routes", async (_req, res) => {
    const result = await pool.query("select * from routes");
    res.json({ routes: result.rows });
  });
  app.use(apiErrorHandler());

  const { server, url } = await listen(app);
  const started = Date.now();
  const response = await fetch(`${url}/api/routes`);
  const elapsed = Date.now() - started;
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(response.headers.get("retry-after"), "5");
  assert.deepEqual(body, { error: "Database unavailable", code: "DB_CONNECTION_ERROR" });
  assert.ok(elapsed < 2000, `expected <2s, got ${elapsed}ms`);

  server.close();
  await pool.end();
});

test("slow query is cut off by response timeout with structured 503 JSON", async () => {
  const app = express();
  app.use("/api", apiResponseTimeout(100));
  app.get("/api/stops", async (_req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    res.json({ stops: [] });
  });
  app.use(apiErrorHandler());

  const { server, url } = await listen(app);
  const response = await fetch(`${url}/api/stops`);
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.code, "REQUEST_TIMEOUT");
  server.close();
});

test("dbUnavailableBody never leaks connection details", () => {
  const body = dbUnavailableBody(
    new DbUnavailableError("DB_CONNECTION_ERROR", "password authentication failed for user secret"),
  );
  assert.deepEqual(body, { error: "Database unavailable", code: "DB_CONNECTION_ERROR" });
  assert.equal(JSON.stringify(body).includes("secret"), false);
});

test("request logger omits response bodies", async () => {
  const lines: string[] = [];
  const originalLog = console.log;
  console.log = (...args: unknown[]) => lines.push(args.join(" "));
  try {
    const app = express();
    app.use(requestLogger());
    app.get("/api/vehicles", (_req, res) => res.json({ vehicles: [{ secret: "BODY_MARKER" }] }));
    const { server, url } = await listen(app);
    await fetch(`${url}/api/vehicles`);
    server.close();
  } finally {
    console.log = originalLog;
  }
  assert.ok(lines.some((line) => line.includes("GET /api/vehicles 200 in")));
  assert.equal(lines.some((line) => line.includes("BODY_MARKER")), false);
});

test("dbHealthCheck reports Postgres + PostGIS status and failure separately", async () => {
  const ok = await dbHealthCheck({
    query: async () => ({ rows: [{ ok: 1, postgis: "3.4.0" }] }),
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.postgis, "3.4.0");
  assert.equal(typeof ok.latencyMs, "number");

  const down = await dbHealthCheck({
    query: () => Promise.reject({ code: "ECONNREFUSED", message: "connect ECONNREFUSED" }),
  });
  assert.equal(down.ok, false);
  assert.equal(down.code, "DB_CONNECTION_ERROR");

  const hang = await dbHealthCheck(
    { query: () => new Promise(() => {}) },
    50,
  );
  assert.equal(hang.ok, false);
  assert.equal(hang.code, "DB_QUERY_TIMEOUT");
});

test("health check does not fail a missing PostGIS extension", async () => {
  const result = await dbHealthCheck({
    query: async () => ({ rows: [{ ok: 1, postgis: null }] }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.postgis, null);
});
