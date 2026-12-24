import { useEffect, useRef } from "react";
import type { MapLibreMap } from "maplibre-gl";
import { createVehicleLayer, type VehicleLayer } from "./vehicleLayer";
import type { MapVehicle } from "./types";

export function useVehicleMarkers(
  mapRef: { current: MapLibreMap | null },
  vehicles: MapVehicle[],
  selectedRouteId: string | null,
  routeColorMap: Map<string, string>,
  onVehicleClick?: (vehicle: MapVehicle) => void
): void {
  const layerRef = useRef<VehicleLayer | null>(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = createVehicleLayer(map);
    layerRef.current = layer;
    return () => {
      layer.destroy();
      layerRef.current = null;
    };
  }, [mapRef]);

  useEffect(() => {
    layerRef.current?.sync(vehicles, selectedRouteId, routeColorMap, onVehicleClick);
  }, [vehicles, selectedRouteId, routeColorMap, onVehicleClick]);

  useEffect(() => {
    let frame = 0;
    const step = (now: number) => {
      layerRef.current?.tick(now);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
}
