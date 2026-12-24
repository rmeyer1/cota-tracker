import type { VehicleFixV2 } from "@shared/contract";
import { haversineMeters } from "./geo";
import { MAX_BUS_SPEED_MPS, MAX_SNAP_DISTANCE_M, type MotionMode } from "./motionTypes";
import type { ShapeProjection } from "./shape";

export { MAX_BUS_SPEED_MPS };
export const BACKWARD_TOLERANCE_M = 30;
export const BACKWARD_MIN_MOVE_M = 15;
export const ZERO_DT_OUTLIER_M = 150;
export const TRIP_CHANGE_FADE_M = 150;

export interface OutlierPrevious {
  fix: VehicleFixV2;
  timeMs: number;
  mode: MotionMode;
  s: number | null;
  shapeId: string | null;
}

export type FixVerdictKind = "ok" | "backward" | "implausible-speed" | "trip-change";

export interface FixVerdict {
  kind: FixVerdictKind;
  fadeOver: boolean;
  reset: boolean;
  displacementM: number;
  impliedSpeedMps: number | null;
}

function isTripChange(previous: VehicleFixV2, next: VehicleFixV2): boolean {
  if (previous.tripId !== null && next.tripId !== null && previous.tripId !== next.tripId) {
    return true;
  }
  return previous.shapeId !== null && next.shapeId !== null && previous.shapeId !== next.shapeId;
}

function isImplausibleSpeed(
  previous: OutlierPrevious,
  nextTimeMs: number,
  displacementM: number,
  maxSpeedMps: number
): { implausible: boolean; impliedSpeedMps: number | null } {
  const dtSec = (nextTimeMs - previous.timeMs) / 1000;
  if (dtSec > 0) {
    const impliedSpeedMps = displacementM / dtSec;
    return { implausible: impliedSpeedMps > maxSpeedMps, impliedSpeedMps };
  }
  return { implausible: displacementM > ZERO_DT_OUTLIER_M, impliedSpeedMps: null };
}

function isBackwardJump(
  previous: OutlierPrevious,
  next: VehicleFixV2,
  projection: ShapeProjection | null,
  displacementM: number,
  maxSnapDistanceM: number
): boolean {
  if (previous.mode !== "shape" || previous.s === null || previous.shapeId === null) return false;
  if (!projection || next.shapeId !== previous.shapeId) return false;
  if (projection.distanceM > maxSnapDistanceM) return false;
  if (displacementM < BACKWARD_MIN_MOVE_M) return false;
  return projection.s < previous.s - BACKWARD_TOLERANCE_M;
}

/** Classifies a new fix against the previous accepted fix on the same vehicle. */
export function classifyFix(
  previous: OutlierPrevious,
  next: VehicleFixV2,
  nextTimeMs: number,
  projection: ShapeProjection | null,
  maxSpeedMps = MAX_BUS_SPEED_MPS,
  maxSnapDistanceM = MAX_SNAP_DISTANCE_M
): FixVerdict {
  const displacementM = haversineMeters(previous.fix.lat, previous.fix.lon, next.lat, next.lon);
  const speed = isImplausibleSpeed(previous, nextTimeMs, displacementM, maxSpeedMps);
  const base = { displacementM, impliedSpeedMps: speed.impliedSpeedMps };
  if (isTripChange(previous.fix, next)) {
    return {
      ...base,
      kind: "trip-change",
      reset: true,
      fadeOver: displacementM > TRIP_CHANGE_FADE_M,
    };
  }
  if (speed.implausible) {
    return { ...base, kind: "implausible-speed", reset: false, fadeOver: true };
  }
  if (isBackwardJump(previous, next, projection, displacementM, maxSnapDistanceM)) {
    return { ...base, kind: "backward", reset: false, fadeOver: true };
  }
  return { ...base, kind: "ok", reset: false, fadeOver: false };
}
