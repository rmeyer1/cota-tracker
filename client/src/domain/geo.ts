export const EARTH_RADIUS_M = 6_371_000;
const RAD_PER_DEG = Math.PI / 180;
export const METERS_PER_DEGREE = EARTH_RADIUS_M * RAD_PER_DEG;

export interface LatLon {
  lat: number;
  lon: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function toRadians(deg: number): number {
  return deg * RAD_PER_DEG;
}

export function haversineMeters(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number
): number {
  const dLat = toRadians(bLat - aLat);
  const dLon = toRadians(bLon - aLon);
  const lat1 = toRadians(aLat);
  const lat2 = toRadians(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanceMeters(a: LatLon, b: LatLon): number {
  return haversineMeters(a.lat, a.lon, b.lat, b.lon);
}

export function bearingDegrees(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number
): number {
  const lat1 = toRadians(aLat);
  const lat2 = toRadians(bLat);
  const dLon = toRadians(bLon - aLon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  if (x === 0 && y === 0) return 0;
  return normalizeHeading(Math.atan2(y, x) / RAD_PER_DEG);
}

export function normalizeHeading(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const wrapped = ((deg % 360) + 360) % 360;
  return wrapped === 0 ? 0 : wrapped;
}

export function shortestArcDegrees(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

export function angularDistanceDegrees(aDeg: number, bDeg: number): number {
  return Math.abs(shortestArcDegrees(aDeg, bDeg));
}

export function lerpLatLon(from: LatLon, to: LatLon, u: number): LatLon {
  return {
    lat: from.lat + (to.lat - from.lat) * u,
    lon: from.lon + (to.lon - from.lon) * u,
  };
}

export function destinationPoint(
  origin: LatLon,
  bearingDeg: number,
  distanceM: number
): LatLon {
  const rad = bearingDeg * RAD_PER_DEG;
  const lat1 = origin.lat * RAD_PER_DEG;
  const lon1 = origin.lon * RAD_PER_DEG;
  const ang = distanceM / EARTH_RADIUS_M;
  const sinLat2 =
    Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(rad);
  const lat2 = Math.asin(clamp(sinLat2, -1, 1));
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(rad) * Math.sin(ang) * Math.cos(lat1),
      Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2)
    );
  return { lat: lat2 / RAD_PER_DEG, lon: lon2 / RAD_PER_DEG };
}
