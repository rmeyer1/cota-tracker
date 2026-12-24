import type { GeoJSONSource, MapLibreMap } from "maplibre-gl";
import { buildRouteGeoJson } from "./routeGeoJson";
import type { RouteShape } from "./types";

export const ROUTES_SOURCE_ID = "cota-routes";
export const ROUTES_LAYER_ID = "cota-routes-line";

export function ensureRouteLayers(map: MapLibreMap): void {
  if (!map.getSource(ROUTES_SOURCE_ID)) {
    map.addSource(ROUTES_SOURCE_ID, {
      type: "geojson",
      data: buildRouteGeoJson([]),
    });
  }
  if (!map.getLayer(ROUTES_LAYER_ID)) {
    map.addLayer({
      id: ROUTES_LAYER_ID,
      type: "line",
      source: ROUTES_SOURCE_ID,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": ["coalesce", ["get", "color"], "#2563eb"],
        "line-width": 4,
        "line-opacity": 0.7,
      },
    });
  }
}

export function setRouteShapes(map: MapLibreMap, shapes: RouteShape[]): void {
  ensureRouteLayers(map);
  const source = map.getSource(ROUTES_SOURCE_ID) as GeoJSONSource | undefined;
  source?.setData(buildRouteGeoJson(shapes));
}
