import type { TrackSample } from "./motionTypes";
import { ensureRouteContrast } from "./routeColor";

export interface VehicleFeatureOptions {
  routeColorMap: ReadonlyMap<string, string>;
  surfaceHex: string;
  selectedRouteIds: readonly string[];
  selectedVehicleId: string | null;
  fallbackRouteHex?: string;
}

export interface VehicleFeatureProperties {
  id: string;
  routeId: string;
  heading: number;
  color: string;
  alpha: number;
  selected: number;
  dimmed: number;
}

export interface VehicleFeature {
  type: "Feature";
  properties: VehicleFeatureProperties;
  geometry: { type: "Point"; coordinates: [number, number] };
}

export interface VehicleFeatureCollection {
  type: "FeatureCollection";
  features: VehicleFeature[];
}

const MIN_ALPHA = 0.002;
const FALLBACK_ROUTE_HEX = "2563eb";

function finiteHeading(heading: number): number {
  return Number.isFinite(heading) ? heading : 0;
}

function featureColor(
  routeId: string,
  options: VehicleFeatureOptions
): string {
  const raw = options.routeColorMap.get(routeId);
  return ensureRouteContrast(
    raw,
    options.surfaceHex,
    options.fallbackRouteHex ?? FALLBACK_ROUTE_HEX
  );
}

function featureFor(sample: TrackSample, options: VehicleFeatureOptions): VehicleFeature | null {
  if (!Number.isFinite(sample.alpha) || sample.alpha <= MIN_ALPHA) return null;
  const selected = options.selectedVehicleId === sample.id ? 1 : 0;
  const routeFilterActive = options.selectedRouteIds.length > 0;
  const routeMatches =
    !routeFilterActive || options.selectedRouteIds.includes(sample.routeId);
  const dimmed = routeFilterActive && !routeMatches && !selected ? 1 : 0;
  return {
    type: "Feature",
    properties: {
      id: sample.id,
      routeId: sample.routeId,
      heading: finiteHeading(sample.heading),
      color: featureColor(sample.routeId, options),
      alpha: Math.min(1, Math.max(0, sample.alpha)),
      selected,
      dimmed,
    },
    geometry: { type: "Point", coordinates: [sample.lon, sample.lat] },
  };
}

/** Converts motion samples into one GeoJSON collection for the GPU symbol layer. */
export function buildVehicleFeatures(
  samples: readonly TrackSample[],
  options: VehicleFeatureOptions
): VehicleFeatureCollection {
  const features: VehicleFeature[] = [];
  for (const sample of samples) {
    const feature = featureFor(sample, options);
    if (feature) features.push(feature);
  }
  return { type: "FeatureCollection", features };
}
