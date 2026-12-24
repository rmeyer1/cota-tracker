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
function excludedSet(exclude: readonly string[] | string | null): Set<string> {
  if (!exclude) return new Set();
  return new Set(Array.isArray(exclude) ? exclude : [exclude as string]);
}

export function collectOverviewShapes(
  bundle: ShapeBundleV2 | null,
  routeColors: ReadonlyMap<string, string>,
  fallbackColor: string,
  excludeRouteIds: readonly string[] | string | null = null
): RouteGeometry[] {
  if (!bundle) return [];
  const excluded = excludedSet(excludeRouteIds);
  const out: RouteGeometry[] = [];
  for (const routeId of Object.keys(bundle.routeShapes).sort()) {
    if (excluded.has(routeId)) continue;
    const color = routeColors.get(routeId) ?? fallbackColor;
    out.push(...collectRouteShapes(bundle, routeId, color, routeId));
  }
  return out;
}

/** Collects shapes for several filtered routes, preserving selection order. */
export function collectRoutesShapes(
  bundle: ShapeBundleV2 | null,
  routeIds: readonly string[],
  routeColors: ReadonlyMap<string, string>,
  fallbackColor: string
): RouteGeometry[] {
  if (!bundle) return [];
  const out: RouteGeometry[] = [];
  for (const routeId of routeIds) {
    const color = routeColors.get(routeId) ?? fallbackColor;
    out.push(...collectRouteShapes(bundle, routeId, color, routeId));
  }
  return out;
}

/** Collects stop points for several filtered routes, de-duplicated by stopId. */
export function collectRoutesStops(
  stopBundle: StopBundleV2 | null,
  routeIds: readonly string[]
): RouteStopPoint[] {
  if (!stopBundle) return [];
  const seen = new Set<string>();
  const out: RouteStopPoint[] = [];
  for (const routeId of routeIds) {
    for (const stop of collectRouteStops(stopBundle, routeId)) {
      if (seen.has(stop.stopId)) continue;
      seen.add(stop.stopId);
      out.push(stop);
    }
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
