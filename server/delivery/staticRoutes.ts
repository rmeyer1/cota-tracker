import type { Express } from "express";
import { sendCachedJson } from "../http-cache";
import { findNearbyStops } from "../static/nearby";
import { staticBundles, type StaticBundleStore } from "../static/store";
import { findStop, listRoutes, listStops, routeDetail } from "../static/v1-reads";
import { requireBundle } from "./staticAvailability";

export interface StaticRoutesDeps {
  store?: StaticBundleStore;
}

function filterStopsByBbox(
  stops: ReturnType<typeof listStops>,
  query: Record<string, unknown>,
): ReturnType<typeof listStops> {
  const { minLat, maxLat, minLon, maxLon } = query;
  if (!minLat || !maxLat || !minLon || !maxLon) return stops;
  const minLa = Number(minLat);
  const maxLa = Number(maxLat);
  const minLo = Number(minLon);
  const maxLo = Number(maxLon);
  return stops.filter(
    (s) =>
      s.stopLat >= minLa && s.stopLat <= maxLa && s.stopLon >= minLo && s.stopLon <= maxLo,
  );
}

function handleRoute(app: Express, store: StaticBundleStore): void {
  app.get("/api/routes/:routeId", (req, res) => {
    const bundle = requireBundle(store, res);
    if (!bundle) return;
    const detail = routeDetail(bundle, String(req.params.routeId));
    if (!detail) return res.status(404).json({ error: "Route not found" });
    sendCachedJson(req, res, detail);
  });
}

function handleStops(app: Express, store: StaticBundleStore): void {
  app.get("/api/stops", (req, res) => {
    const bundle = requireBundle(store, res);
    if (!bundle) return;
    sendCachedJson(req, res, { stops: filterStopsByBbox(listStops(bundle), req.query) });
  });

  app.get("/api/stops/nearby", (req, res) => {
    const { lat, lon, radius } = req.query;
    if (!lat || !lon) return res.status(400).json({ error: "lat and lon required" });
    const bundle = requireBundle(store, res);
    if (!bundle) return;
    const nearby = findNearbyStops(
      bundle.stopsIndex,
      Number(lat),
      Number(lon),
      Number(radius) || 0.5,
    );
    sendCachedJson(req, res, { stops: nearby });
  });

  app.get("/api/stops/:stopId", (req, res) => {
    const bundle = requireBundle(store, res);
    if (!bundle) return;
    const stop = findStop(bundle, String(req.params.stopId));
    if (!stop) return res.status(404).json({ error: "Stop not found" });
    sendCachedJson(req, res, { stop });
  });
}

/** V1 static GTFS reads served from the in-memory bundle, never Postgres. */
export function registerStaticRoutes(
  app: Express,
  deps: StaticRoutesDeps = {},
): void {
  const store = deps.store ?? staticBundles;
  app.get("/api/routes", (req, res) => {
    const bundle = requireBundle(store, res);
    if (!bundle) return;
    sendCachedJson(req, res, { routes: listRoutes(bundle) });
  });
  handleRoute(app, store);
  handleStops(app, store);
}
