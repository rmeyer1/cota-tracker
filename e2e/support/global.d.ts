import type { MapLibreMap } from "maplibre-gl";

declare global {
  interface Window {
    __cotaE2E?: { map: MapLibreMap };
  }
}

export {};
