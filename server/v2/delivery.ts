import type { Express } from "express";
import {
  etaResponseV2Schema,
  tripUpdatesFeedV2Schema,
  vehiclesSnapshotV2Schema,
} from "../../shared/contract";
import { sendCachedJson, SNAPSHOT_CACHE_CONTROL } from "../http-cache";
import { queryText } from "../delivery/query";
import { createV2Source, type V2Source, type V2SourceDeps } from "./source";

export interface V2DeliveryDeps extends V2SourceDeps {
  source?: V2Source;
}

function filterTag(routeId: string | null, tripId: string | null): string {
  const parts: string[] = [];
  if (routeId) parts.push(`-r${encodeURIComponent(routeId)}`);
  if (tripId) parts.push(`-t${encodeURIComponent(tripId)}`);
  return parts.join("");
}

/** Registers additive v2 realtime endpoints; v1 routes stay untouched. */
export function registerRealtimeV2Routes(
  app: Express,
  deps: V2DeliveryDeps = {},
): void {
  const source = deps.source ?? createV2Source(deps);

  app.get("/api/v2/vehicles", (req, res) => {
    const snapshot = vehiclesSnapshotV2Schema.parse(source.snapshot());
    sendCachedJson(req, res, snapshot, {
      etag: `W/"${snapshot.staticVersion}-${snapshot.feedTime}"`,
      cacheControl: SNAPSHOT_CACHE_CONTROL,
    });
  });

  app.get("/api/v2/trip-updates", (req, res) => {
    const routeId = queryText(req, "routeId");
    const tripId = queryText(req, "tripId");
    const feed = tripUpdatesFeedV2Schema.parse(source.tripUpdates({ routeId, tripId }));
    sendCachedJson(req, res, feed, {
      etag: `W/"delays-${feed.staticVersion}-${feed.feedTime}${filterTag(routeId, tripId)}"`,
      cacheControl: SNAPSHOT_CACHE_CONTROL,
    });
  });

  app.get("/api/v2/eta", (req, res) => {
    const stopId = queryText(req, "stopId");
    if (!stopId) {
      res.status(400).json({ error: "stopId is required" });
      return;
    }
    const body = etaResponseV2Schema.parse(source.stopEtas(stopId));
    sendCachedJson(req, res, body, {
      etag: `W/"eta-${body.staticVersion}-${body.feedTime}-${encodeURIComponent(stopId)}"`,
      cacheControl: SNAPSHOT_CACHE_CONTROL,
    });
  });
}
