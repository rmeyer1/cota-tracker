import type { Express, Request, Response } from "express";
import { etaResponseV2Schema, tripUpdatesFeedV2Schema, vehiclesSnapshotV2Schema } from "../../shared/contract";
import { createV2Source, type V2Source, type V2SourceDeps } from "./source";

export interface V2DeliveryDeps extends V2SourceDeps {
  source?: V2Source;
}

function queryText(req: Request, key: string): string | null {
  const raw = req.query[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sendJson(res: Response, body: unknown): void {
  // v2 payloads are tiny and public; let edge caches revalidate every 15s.
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=15, stale-while-revalidate=30");
  res.json(body);
}

/** Registers additive v2 realtime endpoints; v1 routes stay untouched. */
export function registerRealtimeV2Routes(
  app: Express,
  deps: V2DeliveryDeps = {},
): void {
  const source = deps.source ?? createV2Source(deps);

  app.get("/api/v2/vehicles", (_req, res) => {
    const snapshot = vehiclesSnapshotV2Schema.parse(source.snapshot());
    res.setHeader("ETag", `W/"${snapshot.staticVersion}-${snapshot.feedTime}"`);
    sendJson(res, snapshot);
  });

  app.get("/api/v2/trip-updates", (req, res) => {
    const result = source.tripUpdates({
      routeId: queryText(req, "routeId"),
      tripId: queryText(req, "tripId"),
    });
    const feed = tripUpdatesFeedV2Schema.parse(result);
    res.setHeader("ETag", `W/"delays-${feed.staticVersion}-${feed.feedTime}"`);
    sendJson(res, feed);
  });

  app.get("/api/v2/eta", (req, res) => {
    const stopId = queryText(req, "stopId");
    if (!stopId) {
      res.status(400).json({ error: "stopId is required" });
      return;
    }
    const body = etaResponseV2Schema.parse(source.stopEtas(stopId));
    sendJson(res, body);
  });
}

