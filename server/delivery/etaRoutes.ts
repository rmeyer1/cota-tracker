import type { Express } from "express";
import { buildNearbyEtas, buildStopEtas } from "./etaService";
import { sendCachedJson } from "../http-cache";
import { staticBundles, type StaticBundleStore } from "../static/store";
import { requireBundle } from "./staticAvailability";

export interface EtaRoutesDeps {
  store?: StaticBundleStore;
}

/** Legacy v1 ETA heuristic endpoints resolved from the in-memory static bundle. */
export function registerEtaRoutes(app: Express, deps: EtaRoutesDeps = {}): void {
  const store = deps.store ?? staticBundles;
  app.get("/api/eta", (req, res) => {
    const { lat, lon, stopId } = req.query;
    if (!lat || !lon) {
      return res.status(400).json({ error: "lat and lon are required" });
    }
    const bundle = requireBundle(store, res);
    if (!bundle) return;
    const userLat = Number(lat);
    const userLon = Number(lon);

    if (stopId) {
      const result = buildStopEtas(bundle, String(stopId), userLat, userLon);
      if (!result) return res.status(404).json({ error: "Stop not found" });
      return sendCachedJson(req, res, result);
    }

    const results = buildNearbyEtas(bundle, userLat, userLon);
    sendCachedJson(req, res, { results });
  });
}
