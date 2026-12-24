import { useRef } from "react";
import { useCameraMarkers, useIncidentMarkers } from "@/map/use-traffic-markers";
import { useMapLifecycle } from "@/map/use-map-lifecycle";
import { useRouteLayers } from "@/map/use-route-layers";
import { useUserMarker } from "@/map/use-user-marker";
import { useVehicleMarkers } from "@/map/use-vehicle-markers";
import type { BusMapProps } from "@/map/types";

export type {
  BusMapProps,
  MapControls,
  MapTheme,
  MapVehicle,
  RouteShape,
  TrafficCamera,
  TrafficIncident,
  UserLocation,
} from "@/map/types";

export default function BusMap({
  vehicles,
  routeShapes,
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

  useRouteLayers(mapRef, styleReadyRef, routeShapes, styleVersion);
  useVehicleMarkers(
    mapRef,
    vehicles,
    selectedRouteId,
    routeColorMap,
    onVehicleClick
  );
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
