import { normalizeRouteColor } from "./color";
import type { RouteShape } from "./types";

export interface RouteFeature {
  type: "Feature";
  properties: { color: string };
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
}

export interface RouteFeatureCollection {
  type: "FeatureCollection";
  features: RouteFeature[];
}

export function buildRouteGeoJson(shapes: RouteShape[]): RouteFeatureCollection {
  const features: RouteFeature[] = [];
  for (const shape of shapes) {
    if (shape.points.length < 2) continue;
    features.push({
      type: "Feature",
      properties: { color: normalizeRouteColor(shape.routeColor) },
      geometry: {
        type: "LineString",
        coordinates: shape.points.map((point) => [point.lon, point.lat]),
      },
    });
  }
  return { type: "FeatureCollection", features };
}
