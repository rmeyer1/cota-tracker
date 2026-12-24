import type { StopIndexRow, StopsIndex } from "./stops";

export interface NearbyStopRow extends StopIndexRow {
  distance: number;
}

export const DEFAULT_NEARBY_RADIUS_KM = 0.5;
export const NEARBY_LIMIT = 20;

const EARTH_RADIUS_M = 6_371_000;
const RAD = Math.PI / 180;

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Linear haversine scan over the in-memory stops index, matching the retired
 * Matches the former PostGIS query: radius in km, distance in meters, ascending, LIMIT 20.
 */
export function findNearbyStops(
  stopsIndex: StopsIndex,
  lat: number,
  lon: number,
  radiusKm: number = DEFAULT_NEARBY_RADIUS_KM,
  limit: number = NEARBY_LIMIT,
): NearbyStopRow[] {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return [];
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return [];
  if (!Number.isFinite(radiusKm) || radiusKm < 0 || !Number.isFinite(limit) || limit <= 0) return [];
  const maxMeters = radiusKm * 1000;
  const found: NearbyStopRow[] = [];
  for (const stop of Object.values(stopsIndex)) {
    const distance = distanceMeters(lat, lon, stop.stopLat, stop.stopLon);
    if (distance <= maxMeters) found.push({ ...stop, distance });
  }
  found.sort((a, b) => a.distance - b.distance || a.stopId.localeCompare(b.stopId));
  return found.slice(0, limit);
}
