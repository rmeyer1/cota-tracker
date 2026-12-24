export interface GeoPoint {
  lat: number;
  lon: number;
  distTraveled?: number | null;
}

export interface LatLon {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_M = 6_371_000;
const DIST_UNIT_SCALES = [1, 1000, 1609.344] as const;
const UNIT_TOLERANCE = 0.25;

/** Great-circle distance in meters between two WGS84 points. */
export function haversineMeters(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

function haversineTotalMeters(points: LatLon[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Returns the last shape_dist_traveled value when every point has a finite,
 * non-negative, non-decreasing value and the total is positive; else null.
 */
function usableShapeDistanceTotal(points: GeoPoint[]): number | null {
  let previous = -Infinity;
  for (const point of points) {
    const value = point.distTraveled;
    if (value === null || value === undefined || !Number.isFinite(value) || value < 0) {
      return null;
    }
    if (value < previous) return null;
    previous = value;
  }
  return previous > 0 ? previous : null;
}

/** GTFS feeds express shape_dist_traveled in meters, km or miles; pick nearest known unit. */
function detectMeterScale(distTotal: number, haversineTotal: number): number | null {
  if (haversineTotal <= 0 || distTotal <= 0) return null;
  const ratio = haversineTotal / distTotal;
  let best: number = DIST_UNIT_SCALES[0];
  for (const scale of DIST_UNIT_SCALES) {
    if (Math.abs(ratio - scale) < Math.abs(ratio - best)) best = scale;
  }
  return Math.abs(ratio - best) / best <= UNIT_TOLERANCE ? best : null;
}

function fromShapeDistances(points: GeoPoint[], scale: number): number[] {
  const first = points[0].distTraveled ?? 0;
  return clampMonotonic(points.map((point) => ((point.distTraveled ?? 0) - first) * scale));
}

function fromHaversine(points: LatLon[]): number[] {
  const out = [0];
  let cumulative = 0;
  for (let i = 1; i < points.length; i++) {
    cumulative += haversineMeters(points[i - 1], points[i]);
    out.push(Math.round(cumulative * 1000) / 1000);
  }
  return out;
}

function clampMonotonic(values: number[]): number[] {
  const out: number[] = [];
  let previous = 0;
  for (const value of values) {
    const clamped = Math.max(previous, value);
    out.push(Math.round(clamped * 1000) / 1000);
    previous = clamped;
  }
  return out;
}

/**
 * Builds monotonic cumulative meters for a shape. Uses shape_dist_traveled
 * (converted to meters) when it is complete, non-negative and monotonic;
 * otherwise falls back to haversine cumulative distance. Output is always
 * non-decreasing and starts at 0.
 */
export function buildCumulativeDistances(points: GeoPoint[]): number[] {
  if (points.length === 0) return [];
  if (points.length === 1) return [0];

  const distTotal = usableShapeDistanceTotal(points);
  if (distTotal !== null) {
    const havTotal = haversineTotalMeters(points);
    const scale = detectMeterScale(distTotal, havTotal);
    if (scale !== null) return fromShapeDistances(points, scale);
  }
  return fromHaversine(points);
}
