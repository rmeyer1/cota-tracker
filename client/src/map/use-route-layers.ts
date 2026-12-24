import { useEffect } from "react";
import type { MapLibreMap } from "maplibre-gl";
import { setRouteShapes } from "./overlayLayers";
import type { RouteShape } from "./types";

export function useRouteLayers(
  mapRef: { current: MapLibreMap | null },
  styleReadyRef: { current: boolean },
  routeShapes: RouteShape[],
  styleVersion: number
): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    setRouteShapes(map, routeShapes);
  }, [mapRef, styleReadyRef, routeShapes, styleVersion]);
}
