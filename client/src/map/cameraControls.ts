import type { MapControls, UserLocation } from "./types";

export interface CameraControlMap {
  zoomIn: (options?: { duration?: number }) => unknown;
  zoomOut: (options?: { duration?: number }) => unknown;
  flyTo: (options: { center: [number, number]; zoom?: number; duration?: number }) => unknown;
}

const ZOOM_DURATION = 200;
const RECENTER_ZOOM = 15;
const RECENTER_DURATION = 800;
const FOCUS_DURATION = 600;

export function createCameraControls(
  map: CameraControlMap,
  getUserLocation: () => UserLocation | null
): MapControls {
  return {
    zoomIn: () => {
      map.zoomIn({ duration: ZOOM_DURATION });
    },
    zoomOut: () => {
      map.zoomOut({ duration: ZOOM_DURATION });
    },
    recenter: () => {
      const location = getUserLocation();
      if (!location) return;
      map.flyTo({
        center: [location.longitude, location.latitude],
        zoom: RECENTER_ZOOM,
        duration: RECENTER_DURATION,
      });
    },
    focus: (lat: number, lon: number, zoom?: number) => {
      map.flyTo({
        center: [lon, lat],
        zoom: zoom ?? RECENTER_ZOOM,
        duration: FOCUS_DURATION,
      });
    },
  };
}
