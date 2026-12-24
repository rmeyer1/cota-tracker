import { useEffect } from "react";
import type { MapLibreMap } from "maplibre-gl";
import { setRouteLayers } from "./overlayLayers";
import type { MapTheme, RouteShape, RouteStopPoint } from "./types";

export interface RouteLayersInput {
  selected: RouteShape[];
  overview: RouteShape[];
  stops: RouteStopPoint[];
  stopColor?: string;
  theme: MapTheme;
  onStopClick?: (stop: { stopId: string; stopName: string }) => void;
}

export function useRouteLayers(
  mapRef: { current: MapLibreMap | null },
  styleReadyRef: { current: boolean },
  input: RouteLayersInput,
  styleVersion: number
): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    setRouteLayers(map, input);
  }, [mapRef, styleReadyRef, input, styleVersion]);
}
