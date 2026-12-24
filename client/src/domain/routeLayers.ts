import type {
  ShapeBundleV2,
  ShapeGeometryV2,
  StopBundleV2,
} from "@shared/contract";

export interface RoutePoint {
  lat: number;
  lon: number;
}

export interface RouteGeometry {
  routeId: string;
  routeColor: string;
  routeName: string;
  shapeId: string;
  directionId: number | null;
  points: RoutePoint[];
}

export interface RouteStopPoint {
  stopId: string;
  stopName: string;
  lat: number;
  lon: number;
}

function seriesToPoints(series: ShapeGeometryV2): RoutePoint[] {
  const points: RoutePoint[] = [];
  const count = Math.min(series.lon.length, series.lat.length);
  for (let i = 0; i < count; i++) {
    points.push({ lat: series.lat[i], lon: series.lon[i] });
  }
  return points;
}

/** Returns every shape reference for a route (both directions, no slicing). */
export function collectRouteShapes(
  bundle: ShapeBundleV2 | null,
  routeId: string | null,
  routeColor: string,
  routeName: string
): RouteGeometry[] {
  if (!bundle || !routeId) return [];
  const refs = bundle.routeShapes[routeId] ?? [];
  const out: RouteGeometry[] = [];
  for (const ref of refs) {
    const series = bundle.shapes[ref.shapeId];
    if (!series) continue;
    out.push({
      routeId,
      routeColor,
      routeName,
      shapeId: ref.shapeId,
      directionId: ref.directionId,
      points: seriesToPoints(series),
    });
  }
  return out;
}

/** Flattens all routes (except the selected one) into overview line features. */
export function collectOverviewShapes(
  bundle: ShapeBundleV2 | null,
  routeColors: ReadonlyMap<string, string>,
  fallbackColor: string,
  excludeRouteId: string | null = null
): RouteGeometry[] {
  if (!bundle) return [];
  const out: RouteGeometry[] = [];
  for (const routeId of Object.keys(bundle.routeShapes).sort()) {
    if (routeId === excludeRouteId) continue;
    const color = routeColors.get(routeId) ?? fallbackColor;
    out.push(...collectRouteShapes(bundle, routeId, color, routeId));
  }
  return out;
}

export function collectRouteStops(
  stopBundle: StopBundleV2 | null,
  routeId: string | null
): RouteStopPoint[] {
  if (!stopBundle || !routeId) return [];
  const stopIds = stopBundle.routeStops[routeId] ?? [];
  const out: RouteStopPoint[] = [];
  for (const stopId of stopIds) {
    const stop = stopBundle.stops[stopId];
    if (!stop) continue;
    out.push({ stopId, stopName: stop.stopName, lat: stop.lat, lon: stop.lon });
  }
  return out;
}
