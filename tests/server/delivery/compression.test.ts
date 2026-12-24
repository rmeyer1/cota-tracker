import { describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import zlib from "node:zlib";
import type { Server } from "node:http";
import { installCompression, COMPRESSION_THRESHOLD_BYTES } from "../../../server/http-compression";
import { sendCachedJson } from "../../../server/http-cache";

function listen(app: express.Express): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, port });
    });
  });
}

function rawGet(port: number, path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>(
    (resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port, path, method: "GET", headers }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }),
        );
      });
      req.on("error", reject);
      req.end();
    },
  );
}

describe("response compression", () => {
  it("gzips large JSON payloads and leaves small ones uncompressed", async () => {
    const app = express();
    installCompression(app);
    app.get("/large", (_req, res) => res.json({ items: Array.from({ length: 400 }, (_, i) => ({ i, text: "payload" })) }));
    app.get("/small", (_req, res) => res.json({ ok: true }));
    const { server, port } = await listen(app);

    const large = await rawGet(port, "/large", { "Accept-Encoding": "gzip" });
    expect(large.status).toBe(200);
    expect(large.headers["content-encoding"]).toBe("gzip");
    const inflated = zlib.gunzipSync(large.body);
    expect(JSON.parse(inflated.toString()).items).toHaveLength(400);
    expect(large.body.length).toBeLessThan(inflated.length);

    const small = await rawGet(port, "/small", { "Accept-Encoding": "gzip" });
    expect(small.headers["content-encoding"]).toBeUndefined();
    expect(JSON.parse(small.body.toString())).toEqual({ ok: true });
    expect(JSON.stringify({ ok: true }).length).toBeLessThan(COMPRESSION_THRESHOLD_BYTES);
    server.close();
  });

  it("preserves ETag and answers conditional GET with an empty 304", async () => {
    const app = express();
    installCompression(app);
    app.get("/snapshot", (req, res) => {
      sendCachedJson(req, res, { vehicles: Array.from({ length: 300 }, (_, i) => ({ id: `v${i}` })) });
    });
    const { server, port } = await listen(app);

    const first = await rawGet(port, "/snapshot", { "Accept-Encoding": "gzip" });
    expect(first.status).toBe(200);
    expect(first.headers["content-encoding"]).toBe("gzip");
    expect(first.headers.etag).toBeTruthy();
    expect(first.headers["cache-control"]).toContain("s-maxage=15");

    const cached = await rawGet(port, "/snapshot", {
      "Accept-Encoding": "gzip",
      "If-None-Match": String(first.headers.etag),
    });
    expect(cached.status).toBe(304);
    expect(cached.body.length).toBe(0);
    server.close();
  });
});
