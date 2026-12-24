import { describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import {
  apiErrorHandler,
  apiResponseTimeout,
  requestLogger,
  responseTimeoutMs,
} from "../../server/http-guard";

function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

describe("response timeout", () => {
  it("reads API_RESPONSE_TIMEOUT_MS with a sane default", () => {
    expect(responseTimeoutMs({})).toBe(1800);
    expect(responseTimeoutMs({ API_RESPONSE_TIMEOUT_MS: "900" })).toBe(900);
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
    expect(response.headers.get("retry-after")).toBe("5");
    expect(body).toEqual({ error: "Request timed out", code: "REQUEST_TIMEOUT" });
    server.close();
  });

  it("lets fast handlers answer normally before the deadline", async () => {
    const app = express();
    app.use("/api", apiResponseTimeout(500));
    app.get("/api/ok", (_req, res) => res.json({ ok: true }));
    app.use(apiErrorHandler());

    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/ok`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    server.close();
  });
});

describe("error handler and logging", () => {
  it("maps thrown errors to JSON using the handler status", async () => {
    const app = express();
    app.get("/api/boom", () => {
      throw Object.assign(new Error("upstream failed"), { status: 502 });
    });
    app.use(apiErrorHandler());

    const { server, url } = await listen(app);
    const response = await fetch(`${url}/api/boom`);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ message: "upstream failed" });
    server.close();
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
