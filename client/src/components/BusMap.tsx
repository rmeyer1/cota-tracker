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
  MapVehicle,
  RouteShape,
  RouteStopPoint,
  TrafficCamera,
  TrafficIncident,
  UserLocation,
} from "@/map/types";

const NO_SHAPES: RouteShape[] = [];
const NO_STOPS: RouteStopPoint[] = [];

export default function BusMap({
  vehicles,
  routeShapes,
  overviewShapes = NO_SHAPES,
  routeStops = NO_STOPS,
  userLocation,
  selectedRouteId,
  onVehicleClick,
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
    onMapReady,
  });
  const selected = routeShapes.length ? routeShapes : NO_SHAPES;
  const stopColor = selectedRouteId ? routeColorMap.get(selectedRouteId) : undefined;
  const layersInput = useMemo(
    () => ({ selected, overview: overviewShapes, stops: routeStops, stopColor, theme }),
    [selected, overviewShapes, routeStops, stopColor, theme]
  );

  useRouteLayers(mapRef, styleReadyRef, layersInput, styleVersion);
  useVehicleMarkers(mapRef, vehicles, selectedRouteId, routeColorMap, onVehicleClick);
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
