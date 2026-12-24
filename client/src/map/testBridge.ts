import type { MapLibreMap } from "maplibre-gl";

declare global {
  interface Window {
    __cotaE2E?: { map: MapLibreMap };
  }
}

/** Exposes the map instance only in e2e builds (`VITE_E2E=1`). */
export function attachTestMap(map: MapLibreMap): void {
  if (import.meta.env.VITE_E2E !== "1") return;
  window.__cotaE2E = { map };
}
