import type { RouteCatalogRow } from "./routes";
import type { StaticBundleSet } from "./store";
import type { StopIndexRow } from "./stops";

export interface RouteShapePoint {
  lat: number;
  lon: number;
}

export interface RouteDetailV1 {
  route: RouteCatalogRow;
  shapes: Record<string, RouteShapePoint[]>;
}

const MAX_ROUTE_SHAPES = 2;

function ownValue<T>(record: Record<string, T>, key: string): T | null {
  return Object.hasOwn(record, key) ? record[key] : null;
}

/** All catalog routes in catalog (sorted) order, matching /api/routes rows. */
export function listRoutes(bundle: StaticBundleSet): RouteCatalogRow[] {
  return Object.values(bundle.routesCatalog);
}

export function findRoute(bundle: StaticBundleSet, routeId: string): RouteCatalogRow | null {
  return ownValue(bundle.routesCatalog, routeId);
}

/** Every stops.txt row in file order, matching /api/stops rows. */
export function listStops(bundle: StaticBundleSet): StopIndexRow[] {
  return Object.values(bundle.stopsIndex);
}

export function findStop(bundle: StaticBundleSet, stopId: string): StopIndexRow | null {
  return ownValue(bundle.stopsIndex, stopId);
}

function toShapePoints(geometry: { lat: number[]; lon: number[] }): RouteShapePoint[] {
  return geometry.lat.map((lat, index) => ({ lat, lon: geometry.lon[index] }));
}

/** Builds /api/routes/:routeId's route row plus up to two route shapes. */
export function routeDetail(bundle: StaticBundleSet, routeId: string): RouteDetailV1 | null {
  const route = findRoute(bundle, routeId);
  if (!route) return null;
  const shapeIds = [
    ...new Set((bundle.shapes.routeShapes[routeId] ?? []).map((ref) => ref.shapeId)),
  ].slice(0, MAX_ROUTE_SHAPES);
  const shapes: Record<string, RouteShapePoint[]> = {};
  for (const shapeId of shapeIds) {
    const geometry = ownValue(bundle.shapes.shapes, shapeId);
    if (geometry) shapes[shapeId] = toShapePoints(geometry);
  }
  return { route, shapes };
}
