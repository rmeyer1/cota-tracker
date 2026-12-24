import type { VehicleFixV2 } from "@shared/contract";
import { angularDistanceDegrees, clamp } from "./geo";
import { MAX_BUS_SPEED_MPS, MAX_SNAP_DISTANCE_M, type MotionMode } from "./motionTypes";
import { projectOntoShape, type PreparedShape, type ShapeProjection } from "./shape";

export { MAX_SNAP_DISTANCE_M };
export const MAX_HEADING_DIFF_DEG = 60;
export const SNAP_BACKWARD_MARGIN_M = 20;
export const MAX_SNAP_AHEAD_M = 2500;

export type SnapReason = "ok" | "no-shape" | "too-far" | "heading-mismatch" | "outside-window";

export interface SnapPrevious {
  mode: MotionMode;
  shapeId: string | null;
  s: number | null;
}

export interface SnapResult {
  snapped: boolean;
  mode: MotionMode;
  s: number | null;
  shapeId: string | null;
  lat: number;
  lon: number;
  distanceM: number | null;
  tangentBearing: number | null;
  bearing: number | null;
  reason: SnapReason;
  projection: ShapeProjection | null;
}

export type ShapeGetter = (shapeId: string | null) => PreparedShape | null;

export function forwardWindowM(dtSec: number): number {
  const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  return clamp(MAX_BUS_SPEED_MPS * safeDt + 100, 150, MAX_SNAP_AHEAD_M);
}

function gpsResult(
  fix: VehicleFixV2,
  reason: SnapReason,
  projection: ShapeProjection | null
): SnapResult {
  return {
    snapped: false,
    mode: "gps",
    s: null,
    shapeId: null,
    lat: fix.lat,
    lon: fix.lon,
    distanceM: projection ? projection.distanceM : null,
    tangentBearing: null,
    bearing: fix.bearing,
    reason,
    projection,
  };
}

function headingAgrees(fix: VehicleFixV2, tangentBearing: number): boolean {
  if (fix.bearing === null) return true;
  return angularDistanceDegrees(fix.bearing, tangentBearing) <= MAX_HEADING_DIFF_DEG;
}

function insideForwardWindow(
  previous: SnapPrevious | null,
  fix: VehicleFixV2,
  s: number,
  dtSec: number
): boolean {
  if (!previous || previous.mode !== "shape" || previous.s === null) return true;
  if (previous.shapeId !== fix.shapeId) return true;
  const minS = previous.s - SNAP_BACKWARD_MARGIN_M;
  const maxS = previous.s + forwardWindowM(dtSec);
  return s >= minS && s <= maxS;
}

/** Snaps a fix to its trip shape when close, heading-aligned and inside the forward window. */
export function snapFix(
  fix: VehicleFixV2,
  previous: SnapPrevious | null,
  dtSec: number,
  getShape: ShapeGetter,
  maxSnapDistanceM = MAX_SNAP_DISTANCE_M
): SnapResult {
  const shape = fix.shapeId ? getShape(fix.shapeId) : null;
  if (!shape) return gpsResult(fix, "no-shape", null);
  const projection = projectOntoShape(shape, { lat: fix.lat, lon: fix.lon });
  if (projection.distanceM > maxSnapDistanceM) {
    return gpsResult(fix, "too-far", projection);
  }
  if (!headingAgrees(fix, projection.tangentBearing)) {
    return gpsResult(fix, "heading-mismatch", projection);
  }
  if (!insideForwardWindow(previous, fix, projection.s, dtSec)) {
    return gpsResult(fix, "outside-window", projection);
  }
  return {
    snapped: true,
    mode: "shape",
    s: projection.s,
    shapeId: fix.shapeId,
    lat: projection.lat,
    lon: projection.lon,
    distanceM: projection.distanceM,
    tangentBearing: projection.tangentBearing,
    bearing: projection.tangentBearing,
    reason: "ok",
    projection,
  };
}
