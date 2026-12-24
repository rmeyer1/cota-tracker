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
}

export interface MapVehicle {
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
  vehicles: MapVehicle[];
  routeShapes: RouteShape[];
  overviewShapes?: RouteShape[];
  routeStops?: RouteStopPoint[];
  userLocation: UserLocation | null;
  selectedRouteId: string | null;
  onVehicleClick?: (vehicle: MapVehicle) => void;
  theme: MapTheme;
  routeColorMap: Map<string, string>;
  onMapReady?: (controls: MapControls) => void;
  trafficIncidents?: TrafficIncident[];
  trafficCameras?: TrafficCamera[];
  showCameras?: boolean;
}
