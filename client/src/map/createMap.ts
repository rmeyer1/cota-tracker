import { Map as MapLibre, AttributionControl, type MapOptions } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import { getMapStyleUrl, type MapTheme } from "@/config/mapStyles";
import type { UserLocation } from "./types";
import { configureMapWorker } from "./worker";

export const COLUMBUS_CENTER: [number, number] = [-82.9988, 39.9612];
export const INITIAL_ZOOM = 13;
export const MAX_ZOOM = 19;
export const MAX_PITCH = 60;

export interface CreateMapOptions {
  container: HTMLElement;
  theme: MapTheme;
  userLocation: UserLocation | null;
  styleUrl?: string;
}

export function createMap({
  container,
  theme,
  userLocation,
  styleUrl,
}: CreateMapOptions): MapLibre {
  configureMapWorker();

  const center: [number, number] = userLocation
    ? [userLocation.longitude, userLocation.latitude]
    : COLUMBUS_CENTER;

  const options: MapOptions = {
    container,
    center,
    zoom: INITIAL_ZOOM,
    maxZoom: MAX_ZOOM,
    maxPitch: MAX_PITCH,
    style: styleUrl ?? getMapStyleUrl(theme),
    attributionControl: false,
    pitchWithRotate: false,
    dragRotate: false,
    touchPitch: false,
    fadeDuration: 150,
    validateStyle: false,
  };

  const map = new MapLibre(options);
  map.addControl(new AttributionControl({ compact: true }), "bottom-right");
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  return map;
}

export function applyMapTheme(map: MapLibre, theme: MapTheme, styleUrl?: string): boolean {
  const nextUrl = styleUrl ?? getMapStyleUrl(theme);
  if (map.getStyleUrl() === nextUrl) return false;
  map.setStyle(nextUrl, { diff: false });
  return true;
}
