import { MAP_SURFACE_HEX } from "@/config/mapLayers";
import { ensureRouteContrast } from "@/domain/routeColor";
import type { MapTheme, RouteShape, RouteStopPoint } from "./types";

export interface RouteFeature {
  type: "Feature";
  properties: { color: string; routeId: string; directionId: number | null };
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
}

export interface RouteFeatureCollection {
  type: "FeatureCollection";
  features: RouteFeature[];
}

export interface StopFeature {
  type: "Feature";
  properties: { color: string; stopId: string; stopName: string };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface StopFeatureCollection {
  type: "FeatureCollection";
  features: StopFeature[];
}

export function buildRouteGeoJson(
  shapes: RouteShape[],
  theme: MapTheme = "light"
): RouteFeatureCollection {
  const surface = MAP_SURFACE_HEX[theme];
  const features: RouteFeature[] = [];
  for (const shape of shapes) {
    if (shape.points.length < 2) continue;
    features.push({
      type: "Feature",
      properties: {
        color: ensureRouteContrast(shape.routeColor, surface),
        routeId: shape.routeId,
        directionId: shape.directionId ?? null,
      },
      geometry: {
        type: "LineString",
        coordinates: shape.points.map((point) => [point.lon, point.lat]),
      },
    });
  }
  return { type: "FeatureCollection", features };
}

export function buildStopGeoJson(
  stops: RouteStopPoint[],
  routeColor: string,
  theme: MapTheme = "light"
): StopFeatureCollection {
  const color = ensureRouteContrast(routeColor, MAP_SURFACE_HEX[theme]);
  return {
    type: "FeatureCollection",
    features: stops.map((stop) => ({
      type: "Feature",
      properties: { color, stopId: stop.stopId, stopName: stop.stopName },
      geometry: { type: "Point", coordinates: [stop.lon, stop.lat] },
    })),
  };
}
