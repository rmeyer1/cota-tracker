import { clamp } from "./geo";
import { resolveTimings, type LifecycleTimings } from "./lifecycle";
import { DEFAULT_COAST_MS } from "./interpolate";
import { MAX_BUS_SPEED_MPS, MAX_SNAP_DISTANCE_M } from "./motionTypes";
import { DEFAULT_FIX_BUFFER_CAPACITY } from "./fixBuffer";

export const DEFAULT_STANDING_DISTANCE_M = 5;
export const DEFAULT_STANDING_DRIFT_LIMIT_M = 3;

export interface MotionEngineOptions {
  reducedMotion?: boolean;
  fixBufferCapacity?: number;
  standingDistanceM?: number;
  standingDriftLimitM?: number;
  maxSnapDistanceM?: number;
  maxSpeedMps?: number;
  coastMs?: number;
  timings?: Partial<LifecycleTimings>;
  fadeInMs?: number;
  fadeOutMs?: number;
  fadeOverMs?: number;
  blendMs?: number;
}

export interface MotionConfig {
  reducedMotion: boolean;
  fixBufferCapacity: number;
  standingDistanceM: number;
  standingDriftLimitM: number;
  maxSnapDistanceM: number;
  maxSpeedMps: number;
  coastMs: number;
  timings: LifecycleTimings;
}

function pickTiming(value: number | undefined, fallback: number | undefined): number | undefined {
  return value === undefined ? fallback : value;
}

function mergeTimings(options: MotionEngineOptions): Partial<LifecycleTimings> {
  const base = options.timings ?? {};
  return {
    fadeInMs: pickTiming(options.fadeInMs, base.fadeInMs),
    fadeOutMs: pickTiming(options.fadeOutMs, base.fadeOutMs),
    fadeOverMs: pickTiming(options.fadeOverMs, base.fadeOverMs),
    blendMs: pickTiming(options.blendMs, base.blendMs),
  };
}

function bufferCapacity(value: number | undefined): number {
  const capacity = Math.max(2, Math.floor(value ?? DEFAULT_FIX_BUFFER_CAPACITY));
  return Math.min(capacity, 3);
}

export function resolveMotionConfig(options: MotionEngineOptions = {}): MotionConfig {
  return {
    reducedMotion: options.reducedMotion === true,
    fixBufferCapacity: bufferCapacity(options.fixBufferCapacity),
    standingDistanceM: Math.max(0, options.standingDistanceM ?? DEFAULT_STANDING_DISTANCE_M),
    standingDriftLimitM: Math.max(0, options.standingDriftLimitM ?? DEFAULT_STANDING_DRIFT_LIMIT_M),
    maxSnapDistanceM: clamp(options.maxSnapDistanceM ?? MAX_SNAP_DISTANCE_M, 1, 200),
    maxSpeedMps: Math.max(1, options.maxSpeedMps ?? MAX_BUS_SPEED_MPS),
    coastMs: Math.max(0, options.coastMs ?? DEFAULT_COAST_MS),
    timings: resolveTimings(mergeTimings(options)),
  };
}
