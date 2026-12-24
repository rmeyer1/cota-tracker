import { buildCumulativeDistances } from "./geo";
import type {
  RouteShapeEntryV2,
  ShapeBundleV2,
  ShapeSeriesV2,
  TripBundleV2,
  TripIndexEntryV2,
} from "./contract";
import { STATIC_BUNDLE_VERSION } from "./contract";
import type { ShapePointRow, TripRow } from "./rows";

function groupShapePoints(rows: ShapePointRow[]): Map<string, ShapePointRow[]> {
  const byShape = new Map<string, ShapePointRow[]>();
  for (const row of rows) {
    const points = byShape.get(row.shapeId);
    if (points) points.push(row);
    else byShape.set(row.shapeId, [row]);
  }
  return byShape;
}

function toShapeSeries(points: ShapePointRow[]): ShapeSeriesV2 {
  const sorted = [...points].sort((a, b) => a.sequence - b.sequence);
  const cumM = buildCumulativeDistances(
    sorted.map((p) => ({ lat: p.lat, lon: p.lon, distTraveled: p.distTraveled })),
  );
  return {
    lon: sorted.map((p) => p.lon),
    lat: sorted.map((p) => p.lat),
    cumM,
  };
}

function compareRouteShapes(a: RouteShapeEntryV2, b: RouteShapeEntryV2): number {
  const byDirection = (a.directionId ?? 2) - (b.directionId ?? 2);
  return byDirection !== 0 ? byDirection : a.shapeId.localeCompare(b.shapeId);
}

function collectRouteShapes(trips: TripRow[]): Map<string, Map<string, RouteShapeEntryV2>> {
  const byRoute = new Map<string, Map<string, RouteShapeEntryV2>>();
  for (const trip of trips) {
    if (!trip.shapeId) continue;
    const entries = byRoute.get(trip.routeId) ?? new Map<string, RouteShapeEntryV2>();
    const key = `${trip.directionId ?? ""}|${trip.shapeId}`;
    if (!entries.has(key)) {
      entries.set(key, { shapeId: trip.shapeId, directionId: trip.directionId });
    }
    byRoute.set(trip.routeId, entries);
  }
  return byRoute;
}

function buildRouteShapes(
  trips: TripRow[],
  routeIds: string[] | undefined,
): Record<string, RouteShapeEntryV2[]> {
  const byRoute = collectRouteShapes(trips);
  const allRoutes = new Set<string>([...byRoute.keys(), ...(routeIds ?? [])]);
  const out: Record<string, RouteShapeEntryV2[]> = {};
  for (const routeId of [...allRoutes].sort()) {
    out[routeId] = [...(byRoute.get(routeId)?.values() ?? [])].sort(compareRouteShapes);
  }
  return out;
}

export function buildShapeBundle(
  shapeRows: ShapePointRow[],
  tripRows: TripRow[],
  staticVersion: string,
  routeIds?: string[],
): ShapeBundleV2 {
  const shapes: Record<string, ShapeSeriesV2> = {};
  const grouped = groupShapePoints(shapeRows);
  for (const shapeId of [...grouped.keys()].sort()) {
    shapes[shapeId] = toShapeSeries(grouped.get(shapeId)!);
  }
  return {
    v: STATIC_BUNDLE_VERSION,
    staticVersion,
    shapes,
    routeShapes: buildRouteShapes(tripRows, routeIds),
  };
}

export function buildTripBundle(tripRows: TripRow[], staticVersion: string): TripBundleV2 {
  const trips: Record<string, TripIndexEntryV2> = {};
  for (const row of [...tripRows].sort((a, b) => a.tripId.localeCompare(b.tripId))) {
    trips[row.tripId] = {
      routeId: row.routeId,
      shapeId: row.shapeId,
      directionId: row.directionId,
      headsign: row.headsign,
    };
  }
  return { v: STATIC_BUNDLE_VERSION, staticVersion, trips };
}
