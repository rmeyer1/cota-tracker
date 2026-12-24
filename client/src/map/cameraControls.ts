import { effectiveDuration } from "@/domain/motionPreference";
import type { MapControls, UserLocation } from "./types";

export interface CameraControlMap {
  zoomIn: (options?: { duration?: number }) => unknown;
  zoomOut: (options?: { duration?: number }) => unknown;
  flyTo: (options: { center: [number, number]; zoom?: number; duration?: number }) => unknown;
}

export interface CameraControlOptions {
  isReducedMotion?: () => boolean;
}

const ZOOM_DURATION = 200;
const RECENTER_ZOOM = 15;
const RECENTER_DURATION = 800;
const FOCUS_DURATION = 600;

function durationFor(base: number, options: CameraControlOptions): number {
  return effectiveDuration(base, options.isReducedMotion?.() ?? false);
}

export function createCameraControls(
  map: CameraControlMap,
  getUserLocation: () => UserLocation | null,
  options: CameraControlOptions = {}
): MapControls {
  return {
    zoomIn: () => {
      map.zoomIn({ duration: durationFor(ZOOM_DURATION, options) });
    },
    zoomOut: () => {
      map.zoomOut({ duration: durationFor(ZOOM_DURATION, options) });
    },
    recenter: () => {
      const location = getUserLocation();
      if (!location) return;
      map.flyTo({
        center: [location.longitude, location.latitude],
        zoom: RECENTER_ZOOM,
        duration: durationFor(RECENTER_DURATION, options),
      });
    },
    focus: (lat: number, lon: number, zoom?: number) => {
      map.flyTo({
        center: [lon, lat],
        zoom: zoom ?? RECENTER_ZOOM,
        duration: durationFor(FOCUS_DURATION, options),
      });
    },
  };
}
