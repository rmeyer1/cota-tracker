import { useState } from "react";
import type {
  MapControls,
  RouteShape,
  RouteStopPoint,
  TrafficCamera,
  TrafficIncident,
} from "@/components/BusMap";
import BusMap from "@/components/BusMap";
import { TrackerLoadingState } from "./TrackerLoadingState";

export interface VehicleForMap {
  vehicleId: string;
  tripId: string;
  routeId: string;
  latitude: number;
  longitude: number;
  bearing: number;
  speed: number;
  timestamp: number;
  label: string;
  currentStatus: string;
}

export interface UserLocation {
  latitude: number;
  longitude: number;
}

interface Props {
  vehicles: VehicleForMap[];
  routeShapes: RouteShape[];
  overviewShapes: RouteShape[];
  routeStops: RouteStopPoint[];
  userLocation: UserLocation | null;
  selectedRouteId: string | null;
  theme: "light" | "dark";
  routeColorMap: Map<string, string>;
  trafficIncidents: TrafficIncident[];
  trafficCameras: TrafficCamera[];
  showCameras: boolean;
  isLoading: boolean;
  vehicleCount: number;
  onMapReady: (controls: MapControls) => void;
}

/** Full-bleed map layer. Floating HUD chrome lives in ui/ and overlays this. */
export function TrackerMapSection({
  vehicles,
  routeShapes,
  overviewShapes,
  routeStops,
  userLocation,
  selectedRouteId,
  theme,
  routeColorMap,
  trafficIncidents,
  trafficCameras,
  showCameras,
  isLoading,
  vehicleCount,
  onMapReady,
}: Props) {
  const [mapControls, setMapControls] = useState<MapControls | null>(null);
  const showLoading = isLoading && vehicleCount === 0;

  return (
    <div className="absolute inset-0" data-testid="map-layer">
      {showLoading ? (
        <TrackerLoadingState vehicleCount={vehicleCount} />
      ) : (
        <BusMap
          vehicles={vehicles}
          routeShapes={routeShapes}
          overviewShapes={overviewShapes}
          routeStops={routeStops}
          userLocation={userLocation}
          selectedRouteId={selectedRouteId}
          theme={theme}
          routeColorMap={routeColorMap}
          onMapReady={(controls) => {
            setMapControls(controls);
            onMapReady(controls);
          }}
          trafficIncidents={trafficIncidents}
          trafficCameras={trafficCameras}
          showCameras={showCameras}
        />
      )}
      {mapControls && <span className="sr-only" data-testid="map-ready" />}
    </div>
  );
}
