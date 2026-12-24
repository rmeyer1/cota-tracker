import {
  alertsPayload,
  buildEtaResponse,
  buildLiveSnapshot,
  buildTripUpdatesFeed,
  routeList,
  shapeBundle,
  stopBundle,
  tripBundle,
  weatherPayload,
} from "./fixtures.mjs";

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function pathOf(url) {
  return url.pathname;
}

/** Stateless fixture API backing the e2e client: no keys, no upstream network. */
export function handleApi(req, res, url) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "method not allowed" });
  const pathname = pathOf(url);
  if (pathname === "/api/routes") return sendJson(res, 200, { routes: routeList });
  if (pathname === "/api/alerts") return sendJson(res, 200, alertsPayload);
  if (pathname === "/api/weather") return sendJson(res, 200, weatherPayload);
  if (pathname === "/api/traffic") {
    return sendJson(res, 200, { incidents: [], cameras: [], enabled: true });
  }
  if (pathname === "/api/eta") return sendJson(res, 200, { results: [] });
  if (pathname === "/api/v2/vehicles") return sendJson(res, 200, buildLiveSnapshot());
  if (pathname === "/api/v2/static/shapes") return sendJson(res, 200, shapeBundle);
  if (pathname === "/api/v2/static/stops") return sendJson(res, 200, stopBundle);
  if (pathname === "/api/v2/static/trips") return sendJson(res, 200, tripBundle);
  if (pathname === "/api/v2/trip-updates") {
    return sendJson(res, 200, buildTripUpdatesFeed(url.searchParams.get("tripId")));
  }
  if (pathname === "/api/v2/eta") {
    const stopId = url.searchParams.get("stopId");
    if (!stopId) return sendJson(res, 400, { error: "stopId is required" });
    return sendJson(res, 200, buildEtaResponse(stopId));
  }
  return sendJson(res, 404, { error: "not found" });
}
