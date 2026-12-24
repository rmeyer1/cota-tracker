import { Marker, Popup, type MapLibreMap } from "maplibre-gl";
import { normalizeRouteColor } from "./color";
import { createBusMarkerElement, updateBusMarkerElement } from "./markerElements";
import { buildVehiclePopupElement } from "./popupElements";
import type { MapVehicle } from "./types";

const ANIM_DURATION = 4000;
const VEHICLE_Z_INDEX = "500";
const POSITION_EPSILON = 0.000001;

type VehicleClickHandler = ((vehicle: MapVehicle) => void) | undefined;
type ClickRef = { current: VehicleClickHandler };

interface TrackedVehicle {
  marker: Marker;
  popup: Popup;
  element: HTMLElement;
  vehicle: MapVehicle;
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  currentLat: number;
  currentLon: number;
  animStartTime: number;
  routeId: string;
  color: string;
}

export interface VehicleLayer {
  sync(
    vehicles: MapVehicle[],
    selectedRouteId: string | null,
    routeColorMap: Map<string, string>,
    onVehicleClick?: (vehicle: MapVehicle) => void
  ): void;
  tick(now: number): void;
  destroy(): void;
}

function routeLabel(routeId: string): string {
  return routeId.replace(/^0+/, "").slice(0, 4);
}

function updateTarget(tracked: TrackedVehicle, vehicle: MapVehicle, now: number): void {
  const dist =
    Math.abs(tracked.toLat - vehicle.latitude) +
    Math.abs(tracked.toLon - vehicle.longitude);
  if (dist <= POSITION_EPSILON) return;
  tracked.fromLat = tracked.currentLat;
  tracked.fromLon = tracked.currentLon;
  tracked.toLat = vehicle.latitude;
  tracked.toLon = vehicle.longitude;
  tracked.animStartTime = now;
}

function refreshMarker(tracked: TrackedVehicle, vehicle: MapVehicle, color: string): void {
  tracked.vehicle = vehicle;
  if (tracked.routeId !== vehicle.routeId || tracked.color !== color) {
    updateBusMarkerElement(tracked.element, color, routeLabel(vehicle.routeId));
    tracked.routeId = vehicle.routeId;
    tracked.color = color;
  }
  tracked.popup.setDOMContent(buildVehiclePopupElement(vehicle));
}

function createTrackedVehicle(
  map: MapLibreMap,
  vehicle: MapVehicle,
  color: string,
  now: number,
  clickRef: ClickRef
): TrackedVehicle {
  const element = createBusMarkerElement(color, routeLabel(vehicle.routeId));
  element.style.zIndex = VEHICLE_Z_INDEX;
  const popup = new Popup({
    closeButton: true,
    closeOnClick: true,
    focusAfterOpen: false,
    maxWidth: "240px",
  }).setDOMContent(buildVehiclePopupElement(vehicle));
  const marker = new Marker({ element, anchor: "bottom" })
    .setLngLat([vehicle.longitude, vehicle.latitude])
    .setPopup(popup)
    .addTo(map);
  const tracked: TrackedVehicle = {
    marker,
    popup,
    element,
    vehicle,
    fromLat: vehicle.latitude,
    fromLon: vehicle.longitude,
    toLat: vehicle.latitude,
    toLon: vehicle.longitude,
    currentLat: vehicle.latitude,
    currentLon: vehicle.longitude,
    animStartTime: now,
    routeId: vehicle.routeId,
    color,
  };
  marker.on("click", () => clickRef.current?.(tracked.vehicle));
  return tracked;
}

function removeStaleVehicles(
  tracked: Map<string, TrackedVehicle>,
  currentIds: Set<string>
): void {
  tracked.forEach((entry, id) => {
    if (currentIds.has(id)) return;
    entry.marker.remove();
    tracked.delete(id);
  });
}

export function createVehicleLayer(map: MapLibreMap): VehicleLayer {
  const tracked = new Map<string, TrackedVehicle>();
  const clickRef: ClickRef = { current: undefined };

  return {
    sync(vehicles, selectedRouteId, routeColorMap, onVehicleClick) {
      clickRef.current = onVehicleClick;
      const filtered = selectedRouteId
        ? vehicles.filter((v) => v.routeId === selectedRouteId)
        : vehicles;
      const currentIds = new Set(filtered.map((v) => v.vehicleId));
      const now = performance.now();
      removeStaleVehicles(tracked, currentIds);
      filtered.forEach((vehicle) => {
        const color = normalizeRouteColor(routeColorMap.get(vehicle.routeId));
        const existing = tracked.get(vehicle.vehicleId);
        if (existing) {
          updateTarget(existing, vehicle, now);
          refreshMarker(existing, vehicle, color);
          return;
        }
        tracked.set(
          vehicle.vehicleId,
          createTrackedVehicle(map, vehicle, color, now, clickRef)
        );
      });
    },
    tick(now) {
      tracked.forEach((entry) => {
        const raw = Math.min((now - entry.animStartTime) / ANIM_DURATION, 1);
        const eased = 1 - Math.pow(1 - raw, 3);
        const lat = entry.fromLat + (entry.toLat - entry.fromLat) * eased;
        const lon = entry.fromLon + (entry.toLon - entry.fromLon) * eased;
        const moved =
          Math.abs(lat - entry.currentLat) > 1e-7 ||
          Math.abs(lon - entry.currentLon) > 1e-7;
        if (!moved) return;
        entry.currentLat = lat;
        entry.currentLon = lon;
        entry.marker.setLngLat([lon, lat]);
      });
    },
    destroy() {
      tracked.forEach((entry) => entry.marker.remove());
      tracked.clear();
    },
  };
}
