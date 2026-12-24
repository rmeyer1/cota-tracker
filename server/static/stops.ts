import { parseCsv } from "../gtfs-csv";
import type { StopBundleV2, StopPointV2 } from "../../shared/contract";
import type { TripRow } from "./rows";

export interface StopRow {
  stopId: string;
  stopName: string;
  lat: number;
  lon: number;
  stopCode: string | null;
}

/** Full stops.txt row with the field names used by the /api/stops Postgres rows. */
export interface StopIndexRow {
  stopId: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
  stopCode: string | null;
}

export type StopsIndex = Record<string, StopIndexRow>;

export function parseStopRows(csv: string): StopRow[] {
  const rows: StopRow[] = [];
  for (const raw of parseCsv(csv)) {
    const stopId = raw.stop_id?.trim();
    const lat = Number(raw.stop_lat);
    const lon = Number(raw.stop_lon);
    if (!stopId || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const stopCode = raw.stop_code?.trim() || null;
    rows.push({
      stopId,
      stopName: raw.stop_name?.trim() || stopId,
      lat,
      lon,
      stopCode,
    });
  }
  return rows;
}

/** Indexes every parsed stops.txt row by stopId, including unserved stops. */
export function buildStopsIndex(stopRows: StopRow[]): StopsIndex {
  const index: StopsIndex = {};
  for (const row of stopRows) {
    index[row.stopId] = {
      stopId: row.stopId,
      stopName: row.stopName,
      stopLat: row.lat,
      stopLon: row.lon,
      stopCode: row.stopCode,
    };
  }
  return index;
}

/** Parses stops.txt into a stopId-keyed index without trip-serving filtering. */
export function parseStopsIndex(csv: string): StopsIndex {
  return buildStopsIndex(parseStopRows(csv));
}

function collectRouteStops(
  tripRows: TripRow[],
  servedStopIdsByTrip: Record<string, string[]>,
  knownStopIds: Set<string>
): Map<string, Set<string>> {
  const routeByTrip = new Map(tripRows.map((trip) => [trip.tripId, trip.routeId]));
  const byRoute = new Map<string, Set<string>>();
  for (const [tripId, stopIds] of Object.entries(servedStopIdsByTrip)) {
    const routeId = routeByTrip.get(tripId);
    if (!routeId) continue;
    let stops = byRoute.get(routeId);
    if (!stops) {
      stops = new Set();
      byRoute.set(routeId, stops);
    }
    for (const stopId of stopIds) {
      if (knownStopIds.has(stopId)) stops.add(stopId);
    }
  }
  return byRoute;
}

/** Builds a versioned stop bundle with only stops served by at least one route. */
export function buildStopBundle(
  stopRows: StopRow[],
  tripRows: TripRow[],
  servedStopIdsByTrip: Record<string, string[]>,
  staticVersion: string,
  routeIds: string[] = []
): StopBundleV2 {
  const known = new Set(stopRows.map((row) => row.stopId));
  const byRoute = collectRouteStops(tripRows, servedStopIdsByTrip, known);
  const allRoutes = new Set<string>([...byRoute.keys(), ...routeIds]);
  const referenced = new Set<string>();
  const routeStops: Record<string, string[]> = {};
  for (const routeId of [...allRoutes].sort()) {
    const stopIds = [...(byRoute.get(routeId) ?? [])].sort();
    stopIds.forEach((id) => referenced.add(id));
    routeStops[routeId] = stopIds;
  }
  const stops: Record<string, StopPointV2> = {};
  for (const row of stopRows) {
    if (!referenced.has(row.stopId)) continue;
    stops[row.stopId] = { stopName: row.stopName, lat: row.lat, lon: row.lon };
  }
  return { v: 2, staticVersion, stops, routeStops };
}
