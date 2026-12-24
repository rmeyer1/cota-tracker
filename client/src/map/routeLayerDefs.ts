import type { AddLayerObject, MapLibreMap } from "maplibre-gl";
import {
  MAP_CASING_HEX,
  MAP_STOP_RING_HEX,
  ROUTE_DEFAULTS,
  ROUTE_FALLBACK_HEX,
} from "@/config/mapLayers";
import type { MapTheme } from "./types";

export const OVERVIEW_SOURCE_ID = "cota-route-overview";
export const OVERVIEW_LAYER_ID = "cota-route-overview-line";
export const CASING_SOURCE_ID = "cota-route-casing";
export const CASING_LAYER_ID = "cota-route-casing-line";
export const CORE_SOURCE_ID = "cota-route-core";
export const CORE_LAYER_ID = "cota-route-core-line";
export const STOPS_SOURCE_ID = "cota-route-stops";
export const STOPS_LAYER_ID = "cota-route-stops-dot";

const EMPTY_COLLECTION = { type: "FeatureCollection", features: [] } as const;

function lineLayer(
  id: string,
  source: string,
  paint: Record<string, unknown>,
  extra: Partial<AddLayerObject> = {}
): AddLayerObject {
  return {
    id,
    type: "line",
    source,
    layout: { "line-join": "round", "line-cap": "round" },
    paint,
    ...extra,
  } as AddLayerObject;
}

function overviewLayer(): AddLayerObject {
  return lineLayer(OVERVIEW_LAYER_ID, OVERVIEW_SOURCE_ID, {
    "line-color": ["coalesce", ["get", "color"], `#${ROUTE_FALLBACK_HEX}`],
    "line-width": ROUTE_DEFAULTS.overviewWidth,
    "line-opacity": ROUTE_DEFAULTS.overviewOpacity,
  });
}

function casingLayer(theme: MapTheme): AddLayerObject {
  return lineLayer(CASING_LAYER_ID, CASING_SOURCE_ID, {
    "line-color": `#${MAP_CASING_HEX[theme]}`,
    "line-width": ROUTE_DEFAULTS.selectedCasingWidth,
    "line-opacity": ROUTE_DEFAULTS.coreOpacity,
  });
}

function coreLayer(): AddLayerObject {
  return lineLayer(CORE_LAYER_ID, CORE_SOURCE_ID, {
    "line-color": ["coalesce", ["get", "color"], `#${ROUTE_FALLBACK_HEX}`],
    "line-width": ROUTE_DEFAULTS.selectedWidth,
    "line-opacity": ROUTE_DEFAULTS.coreOpacity,
  });
}

function stopLayer(theme: MapTheme): AddLayerObject {
  return {
    id: STOPS_LAYER_ID,
    type: "circle",
    source: STOPS_SOURCE_ID,
    minzoom: ROUTE_DEFAULTS.stopMinZoom,
    paint: {
      "circle-color": ["coalesce", ["get", "color"], `#${ROUTE_FALLBACK_HEX}`],
      "circle-radius": ROUTE_DEFAULTS.stopRadius,
      "circle-stroke-color": `#${MAP_STOP_RING_HEX[theme]}`,
      "circle-stroke-width": ROUTE_DEFAULTS.stopStrokeWidth,
    },
  } as AddLayerObject;
}

const SOURCES: ReadonlyArray<{ id: string }> = [
  { id: OVERVIEW_SOURCE_ID },
  { id: CASING_SOURCE_ID },
  { id: CORE_SOURCE_ID },
  { id: STOPS_SOURCE_ID },
];

export function ensureLayerSources(map: MapLibreMap): void {
  for (const source of SOURCES) {
    if (map.getSource(source.id)) continue;
    map.addSource(source.id, { type: "geojson", data: EMPTY_COLLECTION });
  }
}

export function ensureLayerStyles(map: MapLibreMap, theme: MapTheme): void {
  const layers: Array<[string, () => AddLayerObject]> = [
    [OVERVIEW_LAYER_ID, overviewLayer],
    [CASING_LAYER_ID, () => casingLayer(theme)],
    [CORE_LAYER_ID, coreLayer],
    [STOPS_LAYER_ID, () => stopLayer(theme)],
  ];
  for (const [id, build] of layers) {
    if (map.getLayer(id)) continue;
    map.addLayer(build());
  }
}

export function applyLayerTheme(map: MapLibreMap, theme: MapTheme): void {
  if (map.getLayer(CASING_LAYER_ID)) {
    map.setPaintProperty(CASING_LAYER_ID, "line-color", `#${MAP_CASING_HEX[theme]}`);
  }
  if (map.getLayer(STOPS_LAYER_ID)) {
    map.setPaintProperty(STOPS_LAYER_ID, "circle-stroke-color", `#${MAP_STOP_RING_HEX[theme]}`);
  }
}
