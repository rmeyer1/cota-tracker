import { useEffect, useRef } from "react";
import type { MapLibreMap } from "maplibre-gl";
import type { ShapeBundleV2, VehiclesSnapshotV2 } from "@shared/contract";
import { createVehicleLayer, type VehicleLayer } from "./vehicleLayer";
import type { MapTheme } from "./types";

export interface VehicleLayerInput {
  snapshot: VehiclesSnapshotV2 | null;
  shapes: ShapeBundleV2 | null;
  theme: MapTheme;
  routeColorMap: ReadonlyMap<string, string>;
  selectedRouteIds: readonly string[];
  selectedVehicleId: string | null;
  followVehicleId: string | null;
  liveMode: boolean;
  reducedMotion?: boolean;
  onVehicleClick?: (vehicleId: string) => void;
  onFollowExit?: () => void;
}

function createLayer(
  map: MapLibreMap,
  input: VehicleLayerInput,
  callbacks: { click: { current: VehicleLayerInput["onVehicleClick"] }; exit: { current: VehicleLayerInput["onFollowExit"] } }
): VehicleLayer {
  return createVehicleLayer(map, {
    theme: input.theme,
    shapes: input.shapes,
    onVehicleClick: (id) => callbacks.click.current?.(id),
    onFollowExit: () => callbacks.exit.current?.(),
  });
}

/** Re-applies the latest snapshot and presentation after a style swap recreates the layer. */
function primeLayer(layer: VehicleLayer, input: VehicleLayerInput): void {
  if (input.snapshot) layer.updateSnapshot(input.snapshot);
  layer.setShapes(input.shapes);
  layer.setPresentation({
    theme: input.theme,
    routeColorMap: input.routeColorMap,
    selectedRouteIds: input.selectedRouteIds,
    selectedVehicleId: input.selectedVehicleId,
  });
  layer.setFollowVehicle(input.followVehicleId);
  layer.setLiveMode(input.liveMode);
  layer.setReducedMotion(Boolean(input.reducedMotion));
}

export function useVehicleMarkers(
  mapRef: { current: MapLibreMap | null },
  styleReadyRef: { current: boolean },
  styleVersion: number,
  input: VehicleLayerInput
): void {
  const layerRef = useRef<VehicleLayer | null>(null);
  const clickRef = useRef(input.onVehicleClick);
  const exitRef = useRef(input.onFollowExit);
  const initialRef = useRef(input);
  clickRef.current = input.onVehicleClick;
  exitRef.current = input.onFollowExit;
  initialRef.current = input;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const layer = createLayer(map, initialRef.current, { click: clickRef, exit: exitRef });
    primeLayer(layer, initialRef.current);
    layerRef.current = layer;
    return () => {
      layer.destroy();
      layerRef.current = null;
    };
  }, [mapRef, styleReadyRef, styleVersion]);

  useEffect(() => {
    layerRef.current?.ensureStyle();
  }, [styleVersion]);

  useEffect(() => {
    if (input.snapshot) layerRef.current?.updateSnapshot(input.snapshot);
  }, [input.snapshot]);

  useEffect(() => {
    layerRef.current?.setShapes(input.shapes);
  }, [input.shapes]);

  useEffect(() => {
    layerRef.current?.setPresentation({
      theme: input.theme,
      routeColorMap: input.routeColorMap,
      selectedRouteIds: input.selectedRouteIds,
      selectedVehicleId: input.selectedVehicleId,
    });
  }, [input.theme, input.routeColorMap, input.selectedRouteIds, input.selectedVehicleId]);

  useEffect(() => {
    layerRef.current?.setFollowVehicle(input.followVehicleId);
  }, [input.followVehicleId]);

  useEffect(() => {
    layerRef.current?.setLiveMode(input.liveMode);
  }, [input.liveMode]);

  useEffect(() => {
    layerRef.current?.setReducedMotion(Boolean(input.reducedMotion));
  }, [input.reducedMotion]);
}
