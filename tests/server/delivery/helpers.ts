import express from "express";
import http from "node:http";
import { Server } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { decodeTripFeed } from "../../../server/gtfs-realtime-decoders";
import { registerRealtimeRoutes, registerAuxiliaryRoutes } from "../../../server/delivery/realtimeRoutes";
import { toLegacyTripUpdates } from "../../../server/v1-adapter";

const fixturesDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures");

export const fixtureTrips = decodeTripFeed(
  fs.readFileSync(path.join(fixturesDir, "trip-updates-subset.pb")),
);
export const fixtureUpdates = toLegacyTripUpdates(fixtureTrips.items);

export function listen(app: express.Express): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

export async function serveV1() {
  const app = express();
  registerRealtimeRoutes(app);
  registerAuxiliaryRoutes(app);
  return listen(app);
}

export function request(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: target.hostname,
        port: target.port,
        path: target.pathname + target.search,
        method: "GET",
        headers,
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}
