import { Popup, type GeoJSONSource, type MapLayerMouseEvent, type MapLibreMap } from "maplibre-gl";
import { ROUTE_FALLBACK_HEX } from "@/config/mapLayers";
import { buildRouteGeoJson, buildStopGeoJson } from "./routeGeoJson";
import {
  applyLayerTheme,
  CASING_SOURCE_ID,
  CORE_SOURCE_ID,
  ensureLayerSources,
  ensureLayerStyles,
  OVERVIEW_SOURCE_ID,
  STOPS_LAYER_ID,
  STOPS_SOURCE_ID,
} from "./routeLayerDefs";
import { buildStopPopupElement } from "./stopPopup";
import type { MapTheme, RouteShape, RouteStopPoint } from "./types";

export {
  CASING_LAYER_ID,
  CORE_LAYER_ID,
  OVERVIEW_LAYER_ID,
  STOPS_LAYER_ID,
} from "./routeLayerDefs";

const boundMaps = new WeakSet<MapLibreMap>();
let stopPopup: Popup | null = null;

function setSourceData(map: MapLibreMap, sourceId: string, data: unknown): void {
  const source = map.getSource(sourceId) as GeoJSONSource | undefined;
  source?.setData(data as never);
}

function readStopFeature(event: MapLayerMouseEvent): { stopId: string; stopName: string } | null {
  const feature = event.features?.[0];
  const props = feature?.properties ?? {};
  if (typeof props.stopId !== "string" || typeof props.stopName !== "string") return null;
  return { stopId: props.stopId, stopName: props.stopName };
}

type StopClickHandler = ((stop: { stopId: string; stopName: string }) => void) | undefined;
const stopClickRef: { current: StopClickHandler } = { current: undefined };

function openStopPopup(map: MapLibreMap, event: MapLayerMouseEvent): void {
  const stop = readStopFeature(event);
  if (!stop) return;
  if (stopClickRef.current) {
    stopClickRef.current(stop);
    return;
  }
  stopPopup?.remove();
  stopPopup = new Popup({ closeButton: true, closeOnClick: true, focusAfterOpen: false, maxWidth: "240px" })
    .setLngLat(event.lngLat)
    .setDOMContent(buildStopPopupElement(stop))
    .addTo(map);
}

function bindStopInteractions(map: MapLibreMap): void {
  if (boundMaps.has(map)) return;
  boundMaps.add(map);
  map.on("click", STOPS_LAYER_ID, (event) => openStopPopup(map, event));
  map.on("mouseenter", STOPS_LAYER_ID, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", STOPS_LAYER_ID, () => {
    map.getCanvas().style.cursor = "";
  });
}

export interface RouteLayerData {
  selected: RouteShape[];
  overview: RouteShape[];
  stops: RouteStopPoint[];
  stopColor?: string;
  theme: MapTheme;
  onStopClick?: (stop: { stopId: string; stopName: string }) => void;
}

export function setRouteLayers(map: MapLibreMap, data: RouteLayerData): void {
  ensureLayerSources(map);
  ensureLayerStyles(map, data.theme);
  applyLayerTheme(map, data.theme);
  stopClickRef.current = data.onStopClick;
  bindStopInteractions(map);
  const color = data.stopColor ?? ROUTE_FALLBACK_HEX;
  setSourceData(map, OVERVIEW_SOURCE_ID, buildRouteGeoJson(data.overview, data.theme));
  const selected = buildRouteGeoJson(data.selected, data.theme);
  setSourceData(map, CASING_SOURCE_ID, selected);
  setSourceData(map, CORE_SOURCE_ID, selected);
  setSourceData(map, STOPS_SOURCE_ID, buildStopGeoJson(data.stops, color, data.theme));
}
