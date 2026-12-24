import type { MapLayerMouseEvent, MapLibreMap } from "maplibre-gl";
import { MAP_SURFACE_HEX } from "@/config/mapLayers";
import { ensureRouteContrast } from "@/domain/routeColor";
import type { VehicleFeature, VehicleFeatureCollection } from "@/domain/vehicleFeatures";
import { VEHICLE_LAYER_ID } from "./vehicleLayerDefs";
import type { MapTheme } from "./types";

function firstString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function featureId(event: MapLayerMouseEvent): string | null {
  for (const feature of event.features ?? []) {
    const id = firstString(feature.properties?.id);
    if (id) return id;
  }
  return null;
}

/** Normalizes route colors for contrast against the current basemap surface. */
export function contrastColors(
  routeColorMap: ReadonlyMap<string, string>,
  theme: MapTheme
): Map<string, string> {
  const surface = MAP_SURFACE_HEX[theme];
  const out = new Map<string, string>();
  for (const [routeId, color] of routeColorMap) {
    out.set(routeId, ensureRouteContrast(color, surface));
  }
  return out;
}

function sameFeature(a: VehicleFeature, b: VehicleFeature): boolean {
  const ap = a.properties;
  const bp = b.properties;
  return (
    ap.id === bp.id &&
    ap.routeId === bp.routeId &&
    ap.heading === bp.heading &&
    ap.color === bp.color &&
    ap.alpha === bp.alpha &&
    ap.selected === bp.selected &&
    ap.dimmed === bp.dimmed &&
    a.geometry.coordinates[0] === b.geometry.coordinates[0] &&
    a.geometry.coordinates[1] === b.geometry.coordinates[1]
  );
}

export function sameCollection(
  next: VehicleFeatureCollection,
  previous: VehicleFeatureCollection | null
): boolean {
  if (!previous || next.features.length !== previous.features.length) return false;
  for (let i = 0; i < next.features.length; i++) {
    if (!sameFeature(next.features[i], previous.features[i])) return false;
  }
  return true;
}

export function bindVehicleLayerInteractions(
  map: MapLibreMap,
  onVehicleClick: (vehicleId: string) => void
): () => void {
  const handleClick = (event: MapLayerMouseEvent) => {
    const id = featureId(event);
    if (id) onVehicleClick(id);
  };
  const enter = () => {
    map.getCanvas().style.cursor = "pointer";
  };
  const leave = () => {
    map.getCanvas().style.cursor = "";
  };
  map.on("click", VEHICLE_LAYER_ID, handleClick);
  map.on("mouseenter", VEHICLE_LAYER_ID, enter);
  map.on("mouseleave", VEHICLE_LAYER_ID, leave);
  return () => {
    map.off("click", VEHICLE_LAYER_ID, handleClick);
    map.off("mouseenter", VEHICLE_LAYER_ID, enter);
    map.off("mouseleave", VEHICLE_LAYER_ID, leave);
  };
}
