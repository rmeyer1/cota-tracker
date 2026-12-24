import type { Express } from "express";
import { storage } from "../storage";
import { sendCachedJson } from "../http-cache";

async function routeShapes(routeId: string): Promise<Record<string, { lat: number; lon: number }[]>> {
  const routeTrips = await storage.getTripsByRoute(routeId);
  const shapeIds = [...new Set(routeTrips.map((t) => t.shapeId).filter(Boolean))] as string[];
  const shapeGeometry: Record<string, { lat: number; lon: number }[]> = {};
  for (const shapeId of shapeIds.slice(0, 2)) {
    const points = await storage.getShape(shapeId);
    shapeGeometry[shapeId] = points
      .sort((a, b) => a.shapePtSequence - b.shapePtSequence)
      .map((p) => ({ lat: p.shapePtLat, lon: p.shapePtLon }));
  }
  return shapeGeometry;
}

function handleRoute(app: Express): void {
  app.get("/api/routes/:routeId", async (req, res) => {
    const routeId = String(req.params.routeId);
    const route = await storage.getRoute(routeId);
    if (!route) return res.status(404).json({ error: "Route not found" });
    const shapes = await routeShapes(routeId);
    sendCachedJson(req, res, { route, shapes });
  });
}

function handleStopsList(app: Express): void {
  app.get("/api/stops", async (req, res) => {
    const { minLat, maxLat, minLon, maxLon } = req.query;
    let allStops = await storage.getAllStops();
    if (minLat && maxLat && minLon && maxLon) {
      allStops = allStops.filter(
        (s) =>
          s.stopLat >= Number(minLat) &&
          s.stopLat <= Number(maxLat) &&
          s.stopLon >= Number(minLon) &&
          s.stopLon <= Number(maxLon),
      );
    }
    sendCachedJson(req, res, { stops: allStops });
  });

  app.get("/api/stops/nearby", async (req, res) => {
    const { lat, lon, radius } = req.query;
    if (!lat || !lon) return res.status(400).json({ error: "lat and lon required" });
    const nearby = await storage.getStopsNearby(Number(lat), Number(lon), Number(radius) || 0.5);
    sendCachedJson(req, res, { stops: nearby });
  });

  app.get("/api/stops/:stopId", async (req, res) => {
    const stop = await storage.getStop(String(req.params.stopId));
    if (!stop) return res.status(404).json({ error: "Stop not found" });
    sendCachedJson(req, res, { stop });
  });
}

function handleStops(app: Express): void {
  handleStopsList(app);
}

/** Static GTFS reads from Postgres. Cached at the edge like other snapshots. */
export function registerStaticRoutes(app: Express): void {
  app.get("/api/routes", async (req, res) => {
    const routes = await storage.getAllRoutes();
    sendCachedJson(req, res, { routes });
  });
  handleRoute(app);
  handleStops(app);
}
