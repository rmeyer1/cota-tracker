import { Suspense, lazy, useState } from "react";
import type { ShapeBundleV2, VehiclesSnapshotV2 } from "@shared/contract";
import type {
  MapControls,
  RouteShape,
  RouteStopPoint,
  TrafficCamera,
  TrafficIncident,
} from "@/components/BusMap";
import { TrackerLoadingState } from "./TrackerLoadingState";

const BusMap = lazy(() => import("@/components/BusMap"));

export interface UserLocation {
  latitude: number;
  longitude: number;
}

interface Props {
  snapshot: VehiclesSnapshotV2 | null;
  shapesBundle: ShapeBundleV2 | null;
  routeShapes: RouteShape[];
  overviewShapes: RouteShape[];
  routeStops: RouteStopPoint[];
  userLocation: UserLocation | null;
  selectedRouteIds: string[];
  selectedVehicleId: string | null;
  followVehicleId: string | null;
  liveMode: boolean;
  reducedMotion: boolean;
  theme: "light" | "dark";
  routeColorMap: Map<string, string>;
  trafficIncidents: TrafficIncident[];
  trafficCameras: TrafficCamera[];
  showCameras: boolean;
  isLoading: boolean;
  onVehicleClick: (vehicleId: string) => void;
  onFollowExit: () => void;
  onStopClick: (stop: { stopId: string; stopName: string }) => void;
  onMapReady: (controls: MapControls) => void;
}

/** Full-bleed map layer. Floating HUD chrome lives in ui/ and overlays this. */
export function TrackerMapSection({
  snapshot,
  shapesBundle,
  routeShapes,
  overviewShapes,
  routeStops,
  userLocation,
  selectedRouteIds,
  selectedVehicleId,
  followVehicleId,
  liveMode,
  reducedMotion,
  theme,
  routeColorMap,
  trafficIncidents,
  trafficCameras,
  showCameras,
  isLoading,
  onVehicleClick,
  onFollowExit,
  onStopClick,
  onMapReady,
}: Props) {
  const [mapControls, setMapControls] = useState<MapControls | null>(null);
  const showLoading = isLoading && routeShapes.length === 0;

  return (
    <div className="absolute inset-0" data-testid="map-layer">
      {showLoading ? (
        <TrackerLoadingState vehicleCount={snapshot?.vehicles.length ?? 0} />
      ) : (
        <Suspense fallback={<TrackerLoadingState vehicleCount={snapshot?.vehicles.length ?? 0} />}>
          <BusMap
            snapshot={snapshot}
            shapesBundle={shapesBundle}
            routeShapes={routeShapes}
            overviewShapes={overviewShapes}
            routeStops={routeStops}
            userLocation={userLocation}
            selectedRouteIds={selectedRouteIds}
            selectedVehicleId={selectedVehicleId}
            followVehicleId={followVehicleId}
            liveMode={liveMode}
            reducedMotion={reducedMotion}
            theme={theme}
            routeColorMap={routeColorMap}
            onVehicleClick={onVehicleClick}
            onFollowExit={onFollowExit}
            onStopClick={onStopClick}
            onMapReady={(controls) => {
              setMapControls(controls);
              onMapReady(controls);
            }}
            trafficIncidents={trafficIncidents}
            trafficCameras={trafficCameras}
            showCameras={showCameras}
          />
        </Suspense>
      )}
      {mapControls && <span className="sr-only" data-testid="map-ready" />}
    </div>
  );
}
