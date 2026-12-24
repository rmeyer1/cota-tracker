import type { MapTheme } from "./mapStyles";

// Surface and casing values mirror --hud-map-bg / --hud-ink tokens so map
// layers stay contrast-checked against the same palette the HUD uses.
export const MAP_SURFACE_HEX: Record<MapTheme, string> = {
  light: "eef0f3",
  dark: "0d1015",
};

export const MAP_CASING_HEX: Record<MapTheme, string> = {
  light: "16181c",
  dark: "0b0d10",
};

export const MAP_STOP_RING_HEX: Record<MapTheme, string> = {
  light: "16181c",
  dark: "eceef1",
};

export const ROUTE_DEFAULTS = {
  selectedWidth: 5,
  selectedCasingWidth: 8,
  coreOpacity: 0.92,
  overviewWidth: 2,
  overviewOpacity: 0.22,
  stopMinZoom: 14,
  stopRadius: 5,
  stopStrokeWidth: 2,
} as const;

export const ROUTE_FALLBACK_HEX = "2563eb";

export const VEHICLE_LAYER_DEFAULTS = {
  haloColor: "ffffff",
  haloOpacity: 0.2,
  haloStrokeWidth: 1.5,
  haloRadius: [7, 15, 20] as const,
  zoomStops: [10, 14, 18] as const,
  sizeBase: [0.36, 0.65, 1] as const,
  sizeSelected: [0.5, 0.85, 1.15] as const,
  dimOpacity: 0.3,
  iconHaloWidth: 1.2,
} as const;
