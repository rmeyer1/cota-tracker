import type { ShapeBundleV2, VehiclesSnapshotV2 } from "@shared/contract";
import type { MapTheme } from "@/config/mapStyles";

export type { MapTheme };

export interface UserLocation {
  latitude: number;
  longitude: number;
}

export interface MapControls {
  zoomIn: () => void;
  zoomOut: () => void;
  recenter: () => void;
  focus: (lat: number, lon: number, zoom?: number) => void;
}

export interface RouteShape {
  routeId: string;
  routeColor: string;
  routeName: string;
  shapeId?: string;
  directionId?: number | null;
  points: { lat: number; lon: number }[];
}

export interface RouteStopPoint {
  stopId: string;
  stopName: string;
  lat: number;
  lon: number;
}

export interface TrafficIncident {
  id: string;
  latitude: number;
  longitude: number;
  description: string;
  roadName: string;
  severity: string;
  type: string;
  isRoadClosed: boolean;
}

export interface TrafficCameraView {
  direction: string;
  smallUrl: string;
  largeUrl: string;
  mainRoute: string;
}

export interface TrafficCamera {
  id: string;
  latitude: number;
  longitude: number;
  location: string;
  description: string;
  cameraViews: TrafficCameraView[];
}

export interface BusMapProps {
  snapshot: VehiclesSnapshotV2 | null;
  shapesBundle: ShapeBundleV2 | null;
  routeShapes: RouteShape[];
  overviewShapes?: RouteShape[];
  routeStops?: RouteStopPoint[];
  userLocation: UserLocation | null;
  selectedRouteIds: string[];
  selectedVehicleId: string | null;
  followVehicleId: string | null;
  liveMode: boolean;
  reducedMotion?: boolean;
  onVehicleClick?: (vehicleId: string) => void;
  onFollowExit?: () => void;
  onStopClick?: (stop: { stopId: string; stopName: string }) => void;
  theme: MapTheme;
  routeColorMap: Map<string, string>;
  onMapReady?: (controls: MapControls) => void;
  trafficIncidents?: TrafficIncident[];
  trafficCameras?: TrafficCamera[];
  showCameras?: boolean;
}
