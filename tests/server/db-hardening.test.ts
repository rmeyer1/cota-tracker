import { describe, expect, it } from "vitest";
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
} from "../../server/db";
import { apiErrorHandler, apiResponseTimeout, requestLogger } from "../../server/http-guard";

function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

function unreachablePool() {
  return createGuardedPool(
    {
      connectionString: "postgresql://u:p@127.0.0.1:1/db?sslmode=disable",
      connectionTimeoutMillis: 500,
      query_timeout: 500,
    },
    500,
  );
}

describe("db config", () => {
  it("adds sslmode only when absent", () => {
    expect(resolveConnectionString("postgresql://u:p@host:5432/db")).toBe(
      "postgresql://u:p@host:5432/db?sslmode=no-verify",
    );
    expect(resolveConnectionString("postgresql://u:p@host:5432/db?x=1")).toBe(
      "postgresql://u:p@host:5432/db?x=1&sslmode=no-verify",
    );
    expect(resolveConnectionString("postgresql://u:p@host:5432/db?sslmode=require")).toBe(
      "postgresql://u:p@host:5432/db?sslmode=require",
    );
  });

  it("loads defaults and env overrides", () => {
    expect(loadDbConfig({})).toBeNull();
    const cfg = loadDbConfig({ DATABASE_URL: "postgresql://u:p@host/db" });
    expect(cfg).not.toBeNull();
    expect(cfg!.connectTimeoutMs).toBe(1000);
    expect(cfg!.queryTimeoutMs).toBe(1500);
    expect(cfg!.poolMax).toBe(10);

    const custom = loadDbConfig({
      DATABASE_URL: "postgresql://u:p@host/db",
      PG_CONNECT_TIMEOUT_MS: "750",
      PG_QUERY_TIMEOUT_MS: "900",
      PG_POOL_MAX: "4",
    });
    expect(custom?.connectTimeoutMs).toBe(750);
    expect(custom?.queryTimeoutMs).toBe(900);
    expect(custom?.poolMax).toBe(4);
  });

  it("sets explicit connect and query timeouts on the pool", () => {
    const cfg = loadDbConfig({ DATABASE_URL: "postgresql://u:p@host/db" })!;
    const poolConfig = buildPoolConfig(cfg);
    expect(poolConfig.connectionTimeoutMillis).toBe(1000);
    expect(poolConfig.query_timeout).toBe(1500);
    expect(poolConfig.statement_timeout).toBe(1500);
    expect(poolConfig.allowExitOnIdle).toBe(true);
  });
});

describe("classifyDbError", () => {
  it("maps connectivity and timeout failures to DbUnavailableError", () => {
    const refused = classifyDbError({ code: "ECONNREFUSED", message: "connect ECONNREFUSED" });
    expect(isDbUnavailableError(refused)).toBe(true);
    expect((refused as DbUnavailableError).code).toBe("DB_CONNECTION_ERROR");

    const timeout = classifyDbError(new Error("Query read timeout"));
    expect(isDbUnavailableError(timeout) && timeout.code).toBe("DB_QUERY_TIMEOUT");

    const connectTimeout = classifyDbError(new Error("Connection terminated due to connection timeout"));
    expect(isDbUnavailableError(connectTimeout) && connectTimeout.code).toBe("DB_CONNECT_TIMEOUT");

    const poolTimeout = classifyDbError(new Error("timeout exceeded when trying to connect"));
    expect(isDbUnavailableError(poolTimeout) && poolTimeout.code).toBe("DB_POOL_TIMEOUT");
  });

  it("leaves plain SQL errors as 500-able errors", () => {
    const sqlError = classifyDbError(new Error('relation "routes" does not exist'));
    expect(isDbUnavailableError(sqlError)).toBe(false);

    const syntax = classifyDbError(new Error("syntax error at or near"));
    expect(isDbUnavailableError(syntax)).toBe(false);
    expect(syntax.message).toBe("syntax error at or near");
  });
});

describe("query deadline and guards", () => {
  it("rejects slow queries with DB_QUERY_TIMEOUT", async () => {
    const started = Date.now();
    const never = new Promise((resolve) => setTimeout(resolve, 1000));
    await expect(withQueryDeadline(never, 50)).rejects.toMatchObject({
      name: "DbUnavailableError",
      code: "DB_QUERY_TIMEOUT",
    });
    expect(Date.now() - started).toBeLessThan(400);
  });

  it("fails fast with DB_NOT_CONFIGURED when DATABASE_URL is missing", async () => {
    const { pool } = createDb(null);
    const started = Date.now();
    await expect(pool.query("select 1")).rejects.toMatchObject({ code: "DB_NOT_CONFIGURED" });
    expect(Date.now() - started).toBeLessThan(200);
    await pool.end();
  });

  it("classifies an unreachable Postgres as DB_CONNECTION_ERROR within 2s", async () => {
    const pool = unreachablePool();
    const started = Date.now();
    await expect(pool.query("select 1")).rejects.toMatchObject({ code: "DB_CONNECTION_ERROR" });
    expect(Date.now() - started).toBeLessThan(2000);
    await pool.end();
  });
});

describe("HTTP error handling", () => {
  it("returns fast structured 503 JSON from a DB-backed endpoint when Postgres is unreachable", async () => {
    const pool = unreachablePool();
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

    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(body).toEqual({ error: "Database unavailable", code: "DB_CONNECTION_ERROR" });
    expect(elapsed).toBeLessThan(2000);
    server.close();
    await pool.end();
  });

  it("cuts off a hung handler with a structured 503 JSON error", async () => {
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
    expect(response.status).toBe(503);
    expect(body).toEqual({ error: "Request timed out", code: "REQUEST_TIMEOUT" });
    server.close();
  });

});

describe("error bodies and logging", () => {
  it("never leaks connection details in 503 bodies", () => {
    const body = dbUnavailableBody(
      new DbUnavailableError("DB_CONNECTION_ERROR", "password authentication failed for user secret"),
    );
    expect(body).toEqual({ error: "Database unavailable", code: "DB_CONNECTION_ERROR" });
    expect(JSON.stringify(body).includes("secret")).toBe(false);
  });

  it("logs method, path, status and duration without response bodies", async () => {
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
    expect(lines.some((line) => line.includes("GET /api/vehicles 200 in"))).toBe(true);
    expect(lines.some((line) => line.includes("BODY_MARKER"))).toBe(false);
  });
});
