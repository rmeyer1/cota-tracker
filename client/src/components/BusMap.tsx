import { useMemo, useRef } from "react";
import { useCameraMarkers, useIncidentMarkers } from "@/map/use-traffic-markers";
import { useMapLifecycle } from "@/map/use-map-lifecycle";
import { useRouteLayers } from "@/map/use-route-layers";
import { useUserMarker } from "@/map/use-user-marker";
import { useVehicleMarkers } from "@/map/use-vehicle-markers";
import type { BusMapProps, RouteShape, RouteStopPoint } from "@/map/types";

export type {
  BusMapProps,
  MapControls,
  MapTheme,
  RouteShape,
  RouteStopPoint,
  TrafficCamera,
  TrafficIncident,
  UserLocation,
} from "@/map/types";

const NO_SHAPES: RouteShape[] = [];
const NO_STOPS: RouteStopPoint[] = [];

export default function BusMap({
  snapshot,
  shapesBundle,
  routeShapes,
  overviewShapes = NO_SHAPES,
  routeStops = NO_STOPS,
  userLocation,
  selectedRouteIds,
  selectedVehicleId,
  followVehicleId,
  liveMode,
  reducedMotion = false,
  onVehicleClick,
  onFollowExit,
  onStopClick,
  theme,
  routeColorMap,
  onMapReady,
  trafficIncidents,
  trafficCameras,
  showCameras = false,
}: BusMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { mapRef, styleReadyRef, styleVersion } = useMapLifecycle({
    containerRef,
    theme,
    userLocation,
    reducedMotion,
    onMapReady,
  });
  const selected = routeShapes.length ? routeShapes : NO_SHAPES;
  const stopColor = selectedRouteIds[0] ? routeColorMap.get(selectedRouteIds[0]) : undefined;
  const layersInput = useMemo(
    () => ({ selected, overview: overviewShapes, stops: routeStops, stopColor, theme, onStopClick }),
    [selected, overviewShapes, routeStops, stopColor, theme, onStopClick]
  );

  useRouteLayers(mapRef, styleReadyRef, layersInput, styleVersion);
  useVehicleMarkers(mapRef, styleReadyRef, styleVersion, {
    snapshot,
    shapes: shapesBundle,
    theme,
    routeColorMap,
    selectedRouteIds,
    selectedVehicleId,
    followVehicleId,
    liveMode,
    reducedMotion,
    onVehicleClick,
    onFollowExit,
  });
  useUserMarker(mapRef, userLocation);
  useIncidentMarkers(mapRef, trafficIncidents);
  useCameraMarkers(mapRef, trafficCameras, showCameras);

  return (
    <div
      ref={containerRef}
      className="w-full h-full map-container"
      data-testid="bus-map"
    />
  );
}
