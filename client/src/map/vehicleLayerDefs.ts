import type { AddLayerObject, MapLibreMap } from "maplibre-gl";
import { VEHICLE_LAYER_DEFAULTS } from "@/config/mapLayers";
import { createBusPuckImage } from "./vehicleIcon";

export const VEHICLE_SOURCE_ID = "cota-vehicles";
export const VEHICLE_LAYER_ID = "cota-vehicles-symbol";
export const VEHICLE_HALO_LAYER_ID = "cota-vehicles-halo";
export const VEHICLE_ICON_ID = "cota-bus-puck";

const EMPTY_COLLECTION = { type: "FeatureCollection", features: [] } as const;
const SELECTED_FILTER = ["==", ["get", "selected"], 1] as const;

function selectedCase(base: number, selected: number): unknown[] {
  return ["case", ["==", ["get", "selected"], 1], selected, base];
}

function iconSizeExpression(): unknown {
  const { zoomStops, sizeBase, sizeSelected } = VEHICLE_LAYER_DEFAULTS;
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    zoomStops[0],
    selectedCase(sizeBase[0], sizeSelected[0]),
    zoomStops[1],
    selectedCase(sizeBase[1], sizeSelected[1]),
    zoomStops[2],
    selectedCase(sizeBase[2], sizeSelected[2]),
  ];
}

function haloLayer(): AddLayerObject {
  const { haloColor, haloOpacity, haloRadius, haloStrokeWidth } = VEHICLE_LAYER_DEFAULTS;
  return {
    id: VEHICLE_HALO_LAYER_ID,
    type: "circle",
    source: VEHICLE_SOURCE_ID,
    filter: ["==", ["get", "selected"], 1] as never,
    paint: {
      "circle-color": ["get", "color"],
      "circle-opacity": haloOpacity,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        10,
        haloRadius[0],
        16,
        haloRadius[1],
        19,
        haloRadius[2],
      ],
      "circle-stroke-color": `#${haloColor}`,
      "circle-stroke-width": haloStrokeWidth,
    },
  } as AddLayerObject;
}

function symbolLayer(): AddLayerObject {
  const { dimOpacity, haloColor, iconHaloWidth } = VEHICLE_LAYER_DEFAULTS;
  return {
    id: VEHICLE_LAYER_ID,
    type: "symbol",
    source: VEHICLE_SOURCE_ID,
    layout: {
      "icon-image": VEHICLE_ICON_ID,
      "icon-rotate": ["get", "heading"],
      "icon-rotation-alignment": "map",
      "icon-pitch-alignment": "map",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "symbol-sort-key": ["get", "selected"],
      "icon-size": iconSizeExpression(),
    },
    paint: {
      "icon-color": ["get", "color"],
      "icon-opacity": [
        "*",
        ["get", "alpha"],
        ["case", ["==", ["get", "dimmed"], 1], dimOpacity, 1],
      ],
      "icon-halo-color": `#${haloColor}`,
      "icon-halo-width": iconHaloWidth,
    },
  } as AddLayerObject;
}

/** Keeps vehicle layers above route/stop layers after style swaps. */
function raiseVehicleLayers(map: MapLibreMap): void {
  if (typeof map.moveLayer !== "function") return;
  map.moveLayer(VEHICLE_HALO_LAYER_ID);
  map.moveLayer(VEHICLE_LAYER_ID);
}

export function ensureVehicleLayerStyles(map: MapLibreMap): void {
  if (!map.hasImage(VEHICLE_ICON_ID)) {
    map.addImage(VEHICLE_ICON_ID, createBusPuckImage(), { sdf: true, pixelRatio: 1 });
  }
  if (!map.getSource(VEHICLE_SOURCE_ID)) {
    map.addSource(VEHICLE_SOURCE_ID, { type: "geojson", data: EMPTY_COLLECTION });
  }
  if (!map.getLayer(VEHICLE_HALO_LAYER_ID)) map.addLayer(haloLayer());
  if (!map.getLayer(VEHICLE_LAYER_ID)) map.addLayer(symbolLayer());
  raiseVehicleLayers(map);
}

export { SELECTED_FILTER };
