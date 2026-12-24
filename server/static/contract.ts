// Static bundle contract matching the Epic #31 v2 shape/trip bundle types.
// Types live server-side until shared/contract exists on master; FE-2/BE-3 can
// import them without translation.

export const STATIC_BUNDLE_VERSION = 2 as const;
export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
export const REVALIDATE_CACHE_CONTROL = "public, max-age=0, must-revalidate";

export type DirectionId = 0 | 1 | null;

export interface ShapeSeriesV2 {
  lon: number[];
  lat: number[];
  cumM: number[];
}

export interface RouteShapeEntryV2 {
  shapeId: string;
  directionId: DirectionId;
}

export interface ShapeBundleV2 {
  v: typeof STATIC_BUNDLE_VERSION;
  staticVersion: string;
  shapes: Record<string, ShapeSeriesV2>;
  routeShapes: Record<string, RouteShapeEntryV2[]>;
}

export interface TripIndexEntryV2 {
  routeId: string;
  shapeId: string | null;
  directionId: DirectionId;
  headsign: string | null;
}

export interface TripBundleV2 {
  v: typeof STATIC_BUNDLE_VERSION;
  staticVersion: string;
  trips: Record<string, TripIndexEntryV2>;
}
