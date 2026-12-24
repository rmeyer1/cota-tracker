import { useEffect } from "react";
import { Marker, Popup, type MapLibreMap } from "maplibre-gl";
import { createCameraMarkerElement, createTrafficIncidentElement } from "./markerElements";
import { buildCameraPopupElement, buildIncidentPopupElement } from "./popupElements";
import type { TrafficCamera, TrafficIncident } from "./types";

const NO_INCIDENTS: TrafficIncident[] = [];
const NO_CAMERAS: TrafficCamera[] = [];
const INCIDENT_Z_INDEX = "400";
const CAMERA_Z_INDEX = "350";

function createIncidentMarker(map: MapLibreMap, incident: TrafficIncident): Marker {
  const element = createTrafficIncidentElement(incident.description, incident.isRoadClosed);
  element.style.zIndex = INCIDENT_Z_INDEX;
  const popup = new Popup({
    maxWidth: "220px",
    focusAfterOpen: false,
  }).setDOMContent(buildIncidentPopupElement(incident));
  return new Marker({ element, anchor: "bottom", offset: [0, 4] })
    .setLngLat([incident.longitude, incident.latitude])
    .setPopup(popup)
    .addTo(map);
}

function createCameraMarker(map: MapLibreMap, camera: TrafficCamera): Marker {
  const element = createCameraMarkerElement(camera.location || "Camera");
  element.style.zIndex = CAMERA_Z_INDEX;
  const popup = new Popup({
    maxWidth: "300px",
    focusAfterOpen: false,
  }).setDOMContent(buildCameraPopupElement(camera));
  return new Marker({ element, anchor: "bottom" })
    .setLngLat([camera.longitude, camera.latitude])
    .setPopup(popup)
    .addTo(map);
}

export function useIncidentMarkers(
  mapRef: { current: MapLibreMap | null },
  incidents?: TrafficIncident[]
): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = (incidents ?? NO_INCIDENTS).map((incident) =>
      createIncidentMarker(map, incident)
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [mapRef, incidents]);
}

export function useCameraMarkers(
  mapRef: { current: MapLibreMap | null },
  cameras?: TrafficCamera[],
  showCameras = false
): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !showCameras) return;
    const markers = (cameras ?? NO_CAMERAS).map((camera) =>
      createCameraMarker(map, camera)
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [mapRef, cameras, showCameras]);
}
