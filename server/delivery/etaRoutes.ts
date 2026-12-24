import type { Express } from "express";
import { buildNearbyEtas, buildStopEtas } from "./etaService";
import { sendCachedJson } from "../http-cache";

/** Legacy v1 ETA heuristic endpoints. */
export function registerEtaRoutes(app: Express): void {
  app.get("/api/eta", async (req, res) => {
    const { lat, lon, stopId } = req.query;
    if (!lat || !lon) {
      return res.status(400).json({ error: "lat and lon are required" });
    }
    const userLat = Number(lat);
    const userLon = Number(lon);

    if (stopId) {
      const result = await buildStopEtas(String(stopId), userLat, userLon);
      if (!result) return res.status(404).json({ error: "Stop not found" });
      return sendCachedJson(req, res, result);
    }

    const results = await buildNearbyEtas(userLat, userLon);
    sendCachedJson(req, res, { results });
  });
}
