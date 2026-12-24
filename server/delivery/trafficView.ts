import type {
  TrafficCamera,
  TrafficData,
  TrafficIncident,
} from "../traffic";

export interface TrimmedIncident {
  id: string;
  latitude: number;
  longitude: number;
  description: string;
  roadName: string;
  severity: string;
  type: string;
  isRoadClosed: boolean;
}

export interface TrimmedTraffic {
  incidents: TrimmedIncident[];
  cameras: TrimmedCamera[];
  lastUpdated: number;
  enabled: boolean;
}

export interface TrimmedCamera {
  id: string;
  latitude: number;
  longitude: number;
  location: string;
  description: string;
  cameraViews: TrimmedCameraView[];
}

export interface TrimmedCameraView {
  direction: string;
  smallUrl: string;
  largeUrl: string;
  mainRoute: string;
}

function trimIncident(incident: TrafficIncident): TrimmedIncident {
  return {
    id: incident.id,
    latitude: incident.latitude,
    longitude: incident.longitude,
    description: incident.description,
    roadName: incident.roadName,
    severity: incident.severity,
    type: incident.type,
    isRoadClosed: incident.isRoadClosed,
  };
}

function trimView(view: TrafficCamera["cameraViews"][number]): TrimmedCameraView {
  return {
    direction: view.direction,
    smallUrl: view.smallUrl,
    largeUrl: view.largeUrl,
    mainRoute: view.mainRoute,
  };
}

function trimCamera(camera: TrafficCamera): TrimmedCamera {
  const first = camera.cameraViews?.[0];
  return {
    id: camera.id,
    latitude: camera.latitude,
    longitude: camera.longitude,
    location: camera.location,
    description: camera.description,
    cameraViews: first ? [trimView(first)] : [],
  };
}

/**
 * Trims OHGO traffic for the map: drops incident fields the client never
 * renders and keeps only the primary camera view (the popup reads [0]).
 */
export function trimTraffic(data: TrafficData): TrimmedTraffic {
  return {
    incidents: data.incidents.map(trimIncident),
    cameras: data.cameras.map(trimCamera),
    lastUpdated: data.lastUpdated,
    enabled: data.enabled,
  };
}
