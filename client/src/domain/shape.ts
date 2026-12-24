import type { ShapeGeometryV2 } from "@shared/contract";
import {
  bearingDegrees,
  clamp,
  haversineMeters,
  METERS_PER_DEGREE,
  toRadians,
  type LatLon,
} from "./geo";

export interface PreparedShape {
  lon: number[];
  lat: number[];
  cumM: number[];
  totalM: number;
}

export interface ShapePoint {
  s: number;
  lat: number;
  lon: number;
  segmentIndex: number;
  tangentBearing: number;
}

export interface ShapeProjection extends ShapePoint {
  distanceM: number;
}

export const TANGENT_HALF_WINDOW_M = 10;

function isFiniteCoord(geometry: ShapeGeometryV2): boolean {
  const n = geometry.lon.length;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(geometry.lon[i]) || !Number.isFinite(geometry.lat[i])) return false;
    if (geometry.lat[i] < -90 || geometry.lat[i] > 90) return false;
    if (geometry.lon[i] < -180 || geometry.lon[i] > 180) return false;
  }
  return true;
}

function computeCumM(lon: number[], lat: number[]): number[] {
  const cum = [0];
  for (let i = 1; i < lon.length; i++) {
    cum.push(cum[i - 1] + haversineMeters(lat[i - 1], lon[i - 1], lat[i], lon[i]));
  }
  return cum;
}

function isUsableCumM(cum: number[], n: number): boolean {
  if (cum.length !== n || !Number.isFinite(cum[0]) || cum[0] > 1e-6) return false;
  for (let i = 1; i < n; i++) {
    if (!Number.isFinite(cum[i]) || cum[i] < cum[i - 1]) return false;
  }
  return cum[n - 1] > 0;
}

function hasValidArrays(geometry: ShapeGeometryV2 | null | undefined): boolean {
  if (!geometry) return false;
  const { lon, lat, cumM } = geometry;
  if (!Array.isArray(lon) || !Array.isArray(lat) || !Array.isArray(cumM)) return false;
  const n = lon.length;
  return n >= 2 && lat.length === n && cumM.length === n && isFiniteCoord(geometry);
}

export function prepareShape(geometry: ShapeGeometryV2 | null | undefined): PreparedShape | null {
  if (!hasValidArrays(geometry)) return null;
  const shape = geometry as ShapeGeometryV2;
  const n = shape.lon.length;
  const cumulative = isUsableCumM(shape.cumM, n) ? [...shape.cumM] : computeCumM(shape.lon, shape.lat);
  const totalM = cumulative[n - 1];
  if (!(totalM > 0)) return null;
  return { lon: [...shape.lon], lat: [...shape.lat], cumM: cumulative, totalM };
}

export function shapeLength(shape: PreparedShape): number {
  return shape.totalM;
}

function segmentBearing(shape: PreparedShape, index: number): number {
  return bearingDegrees(
    shape.lat[index],
    shape.lon[index],
    shape.lat[index + 1],
    shape.lon[index + 1]
  );
}

function segmentIndexAt(shape: PreparedShape, s: number): number {
  let lo = 0;
  let hi = shape.cumM.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (shape.cumM[mid + 1] < s) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function pointAtDistance(shape: PreparedShape, distance: number): ShapePoint {
  const s = clamp(distance, 0, shape.totalM);
  const index = segmentIndexAt(shape, s);
  const start = shape.cumM[index];
  const segLen = shape.cumM[index + 1] - start;
  const fraction = segLen > 0 ? clamp((s - start) / segLen, 0, 1) : 0;
  const lat = shape.lat[index] + (shape.lat[index + 1] - shape.lat[index]) * fraction;
  const lon = shape.lon[index] + (shape.lon[index + 1] - shape.lon[index]) * fraction;
  return {
    s,
    lat,
    lon,
    segmentIndex: index,
    tangentBearing: segmentBearing(shape, index),
  };
}

export function tangentAtDistance(
  shape: PreparedShape,
  distance: number,
  halfWindowM = TANGENT_HALF_WINDOW_M
): number {
  const clamped = clamp(distance, 0, shape.totalM);
  const before = pointAtDistance(shape, clamped - halfWindowM);
  const after = pointAtDistance(shape, clamped + halfWindowM);
  const moved = haversineMeters(before.lat, before.lon, after.lat, after.lon);
  if (moved < 0.5) return pointAtDistance(shape, clamped).tangentBearing;
  return bearingDegrees(before.lat, before.lon, after.lat, after.lon);
}

export function projectOntoShape(shape: PreparedShape, query: LatLon): ShapeProjection {
  const kx = METERS_PER_DEGREE * Math.cos(toRadians(query.lat));
  const ky = METERS_PER_DEGREE;
  let bestDist2 = Infinity;
  let bestIndex = 0;
  let bestT = 0;
  for (let i = 0; i < shape.lon.length - 1; i++) {
    const ax = (shape.lon[i] - query.lon) * kx;
    const ay = (shape.lat[i] - query.lat) * ky;
    const bx = (shape.lon[i + 1] - query.lon) * kx;
    const by = (shape.lat[i + 1] - query.lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? clamp(-(ax * dx + ay * dy) / len2, 0, 1) : 0;
    const px = ax + t * dx;
    const py = ay + t * dy;
    const dist2 = px * px + py * py;
    if (dist2 < bestDist2) {
      bestDist2 = dist2;
      bestIndex = i;
      bestT = t;
    }
  }
  const startS = shape.cumM[bestIndex];
  const s = startS + bestT * (shape.cumM[bestIndex + 1] - startS);
  const lat = shape.lat[bestIndex] + (shape.lat[bestIndex + 1] - shape.lat[bestIndex]) * bestT;
  const lon = shape.lon[bestIndex] + (shape.lon[bestIndex + 1] - shape.lon[bestIndex]) * bestT;
  return {
    s,
    lat,
    lon,
    segmentIndex: bestIndex,
    tangentBearing: tangentAtDistance(shape, s),
    distanceM: haversineMeters(query.lat, query.lon, lat, lon),
  };
}
