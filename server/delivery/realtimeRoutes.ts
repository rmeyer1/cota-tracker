import type { Express } from "express";
import { getCachedTripUpdates, getCachedVehicles, getLastFetchTime } from "../cache/liveState";
import { getCachedAlerts } from "../cache/liveState";
import { getCachedTraffic } from "../traffic";
import { getCachedWeather } from "../weather";
import { getClientCount, isWebSocketAvailable } from "../websocket";
import { sendCachedJson } from "../http-cache";
import { queryText } from "./query";
import { filterLegacyTripUpdates } from "./tripUpdatesTrim";
import { trimTraffic } from "./trafficView";

/** Legacy v1 realtime endpoints. Shapes stay byte-compatible with the old routes. */
export function registerRealtimeRoutes(app: Express): void {
  app.get("/api/vehicles", (req, res) => {
    const vehicles = getCachedVehicles();
    sendCachedJson(req, res, {
      vehicles,
      lastUpdated: getLastFetchTime(),
      count: vehicles.length,
    });
  });

  app.get("/api/vehicles/:routeId", (req, res) => {
    const vehicles = getCachedVehicles().filter((v) => v.routeId === req.params.routeId);
    sendCachedJson(req, res, { vehicles, count: vehicles.length });
  });

  app.get("/api/trip-updates", (req, res) => {
    const updates = filterLegacyTripUpdates(getCachedTripUpdates(), {
      routeId: queryText(req, "routeId"),
      tripId: queryText(req, "tripId"),
    });
    sendCachedJson(req, res, { updates, count: updates.length });
  });

  app.get("/api/trip-updates/:tripId", (req, res) => {
    const update = getCachedTripUpdates().find((u) => u.tripId === req.params.tripId);
    sendCachedJson(req, res, update ? { update } : { update: null });
  });

  app.get("/api/weather", (req, res) => {
    sendCachedJson(req, res, getCachedWeather());
  });

  app.get("/api/alerts", (req, res) => {
    const alerts = getCachedAlerts();
    sendCachedJson(req, res, { alerts, count: alerts.length });
  });
}

export function registerAuxiliaryRoutes(app: Express): void {
  app.get("/api/traffic", (req, res) => {
    sendCachedJson(req, res, trimTraffic(getCachedTraffic()));
  });

  app.get("/api/ws-status", (req, res) => {
    sendCachedJson(req, res, {
      available: isWebSocketAvailable(),
      clientCount: getClientCount(),
    });
  });
}
