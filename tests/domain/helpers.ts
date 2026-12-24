import type {
  ShapeBundleV2,
  ShapeGeometryV2,
  VehicleFixV2,
  VehiclesSnapshotV2,
} from "../../shared/contract";
import {
  EARTH_RADIUS_M,
  METERS_PER_DEGREE,
  haversineMeters,
  toRadians,
} from "../../client/src/domain/geo";

export const T0_MS = 1_800_000_000_000;

export function makeFix(overrides: Partial<VehicleFixV2> = {}): VehicleFixV2 {
  const fix: VehicleFixV2 = {
    id: "bus-1",
    routeId: "001",
    tripId: "trip-1",
    shapeId: "shape-1",
    directionId: 0,
    lat: 40.0,
    lon: -83.0,
    bearing: 90,
    speed: 10,
    timestamp: Math.floor(T0_MS / 1000),
    stopId: null,
    stopSequence: null,
    ...overrides,
  };
  return fix;
}

export function makeSnapshot(
  vehicles: VehicleFixV2[],
  serverTimeMs = T0_MS,
  feedTimeSeconds = Math.floor(serverTimeMs / 1000)
): VehiclesSnapshotV2 {
  return {
    v: 2,
    feedTime: feedTimeSeconds,
    serverTime: serverTimeMs,
    staticVersion: "test",
    vehicles,
  };
}

/** Straight east-west polyline from (lat, lon) for `lengthM` at spacing `stepM`. */
export function makeLineGeometry(
  lat: number,
  lon: number,
  lengthM: number,
  stepM = 100,
  bearingDeg = 90
): ShapeGeometryV2 {
  const points = Math.max(2, Math.round(lengthM / stepM) + 1);
  const rad = toRadians(bearingDeg);
  const dLat = (Math.cos(rad) * stepM) / METERS_PER_DEGREE;
  const kx = METERS_PER_DEGREE * Math.cos(toRadians(lat));
  const dLon = (Math.sin(rad) * stepM) / kx;
  const lats: number[] = [];
  const lons: number[] = [];
  const cumM: number[] = [];
  for (let i = 0; i < points; i++) {
    lats.push(lat + dLat * i);
    lons.push(lon + dLon * i);
    cumM.push(0);
  }
  for (let i = 1; i < points; i++) {
    cumM[i] = cumM[i - 1] + haversineMeters(lats[i - 1], lons[i - 1], lats[i], lons[i]);
  }
  return { lon: lons, lat: lats, cumM };
}

/** L-shaped corner polyline: 400 m east then 400 m north from (lat, lon). */
export function makeCornerGeometry(lat: number, lon: number): ShapeGeometryV2 {
  const kx = METERS_PER_DEGREE * Math.cos(toRadians(lat));
  const eastPerM = 1 / kx;
  const northPerM = 1 / METERS_PER_DEGREE;
  const lons: number[] = [];
  const lats: number[] = [];
  for (let i = 0; i <= 8; i++) {
    lons.push(lon + eastPerM * 50 * i);
    lats.push(lat);
  }
  for (let i = 1; i <= 8; i++) {
    lons.push(lon + eastPerM * 400);
    lats.push(lat + northPerM * 50 * i);
  }
  const cumM: number[] = [0];
  for (let i = 1; i < lons.length; i++) {
    cumM.push(cumM[i - 1] + haversineMeters(lats[i - 1], lons[i - 1], lats[i], lons[i]));
  }
  return { lon: lons, lat: lats, cumM };
}

export function makeShapeBundle(shapes: Record<string, ShapeGeometryV2>): ShapeBundleV2 {
  return { v: 2, staticVersion: "test", shapes, routeShapes: {} };
}

/** Point at a distance west→east along an east-heading line. */
export function pointEastOf(lat: number, lon: number, meters: number): { lat: number; lon: number } {
  const kx = METERS_PER_DEGREE * Math.cos(toRadians(lat));
  return { lat, lon: lon + meters / kx };
}

export function metersBetween(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  return haversineMeters(a.lat, a.lon, b.lat, b.lon);
}

export { EARTH_RADIUS_M };
