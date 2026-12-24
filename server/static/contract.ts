// HTTP caching directives for the immutable v2 static bundles.
// Bundle payload schemas and types are the shared `shared/contract` definitions;
// this module re-exports them under their historical static-bundle names.

export const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
export const REVALIDATE_CACHE_CONTROL = "public, max-age=0, must-revalidate";

export { STATIC_BUNDLE_VERSION } from "../../shared/contract";

export type {
  DirectionId,
  RouteShapeRefV2 as RouteShapeEntryV2,
  ShapeBundleV2,
  ShapeGeometryV2 as ShapeSeriesV2,
  TripBundleV2,
  TripEntryV2 as TripIndexEntryV2,
  TripMapV2,
} from "../../shared/contract";
