import {
  bearingDegrees,
  clamp,
  destinationPoint,
  haversineMeters,
  lerpLatLon,
} from "./geo";
import { easeOutCubic } from "./lifecycle";
import type { IntervalSpec, PathPoint, StandingAnchor } from "./motionTypes";
import { pointAtDistance, tangentAtDistance, type PreparedShape } from "./shape";

export const DEFAULT_COAST_MS = 10_000;
export const MIN_COAST_SPEED_MPS = 0.3;

export interface SampledPath {
  lat: number;
  lon: number;
  s: number | null;
  bearing: number | null;
  coasting: boolean;
  holding: boolean;
  standing: boolean;
}

function holdAt(point: PathPoint, standing: boolean): SampledPath {
  return {
    lat: point.lat,
    lon: point.lon,
    s: point.s,
    bearing: point.bearing,
    coasting: false,
    holding: true,
    standing,
  };
}

function clampToAnchor(
  anchor: StandingAnchor,
  lat: number,
  lon: number,
  limitM: number
): { lat: number; lon: number } {
  const dist = haversineMeters(anchor.lat, anchor.lon, lat, lon);
  if (dist <= limitM) return { lat, lon };
  if (dist <= 0 || limitM <= 0) return { lat: anchor.lat, lon: anchor.lon };
  return destinationPoint(anchor, bearingDegrees(anchor.lat, anchor.lon, lat, lon), limitM);
}

function shapeTangent(shape: PreparedShape | null, s: number | null): number | null {
  if (!shape || s === null) return null;
  return tangentAtDistance(shape, s);
}

function shapeSample(spec: IntervalSpec, u: number): SampledPath | null {
  const shape = spec.shape;
  const fromS = spec.from.s;
  const toS = spec.to.s;
  if (!shape || fromS === null || toS === null) return null;
  const s = clamp(fromS + (toS - fromS) * u, 0, shape.totalM);
  const point = pointAtDistance(shape, s);
  return {
    lat: point.lat,
    lon: point.lon,
    s,
    bearing: shapeTangent(shape, s),
    coasting: false,
    holding: false,
    standing: false,
  };
}

function gpsBearing(spec: IntervalSpec): number | null {
  if (spec.to.bearing !== null) return spec.to.bearing;
  const moved = haversineMeters(spec.from.lat, spec.from.lon, spec.to.lat, spec.to.lon);
  if (moved <= 0.5) return spec.from.bearing;
  return bearingDegrees(spec.from.lat, spec.from.lon, spec.to.lat, spec.to.lon);
}

function gpsSample(spec: IntervalSpec, u: number): SampledPath {
  const pos = lerpLatLon(spec.from, spec.to, u);
  return {
    lat: pos.lat,
    lon: pos.lon,
    s: null,
    bearing: gpsBearing(spec),
    coasting: false,
    holding: false,
    standing: false,
  };
}

function sampleStanding(spec: IntervalSpec, u: number, driftLimitM: number): SampledPath {
  const anchor = spec.anchor ?? spec.from;
  const eased = easeOutCubic(u);
  const target = lerpLatLon(anchor, spec.to, eased);
  const clamped = clampToAnchor(anchor, target.lat, target.lon, driftLimitM);
  return {
    lat: clamped.lat,
    lon: clamped.lon,
    s: spec.to.s,
    bearing: spec.mode === "shape" ? shapeTangent(spec.shape, spec.to.s) : spec.to.bearing,
    coasting: false,
    holding: false,
    standing: true,
  };
}

function coastShape(spec: IntervalSpec, elapsedMs: number, coastMs: number): SampledPath | null {
  const shape = spec.shape;
  const fromS = spec.from.s;
  const toS = spec.to.s;
  if (!shape || fromS === null || toS === null) return null;
  const speed = spec.coastSpeedMps;
  if (!(speed > MIN_COAST_SPEED_MPS)) return null;
  const direction = Math.sign(toS - fromS) || 1;
  const coasted = (direction * speed * Math.min(elapsedMs, coastMs)) / 1000;
  const s = clamp(toS + coasted, 0, shape.totalM);
  const point = pointAtDistance(shape, s);
  return {
    lat: point.lat,
    lon: point.lon,
    s,
    bearing: shapeTangent(shape, s),
    coasting: true,
    holding: elapsedMs > coastMs,
    standing: false,
  };
}

function coastGps(spec: IntervalSpec, elapsedMs: number, coastMs: number): SampledPath | null {
  const speed = spec.coastSpeedMps;
  if (!(speed > MIN_COAST_SPEED_MPS)) return null;
  const bearing = gpsBearing(spec);
  if (bearing === null) return null;
  const coasted = (speed * Math.min(elapsedMs, coastMs)) / 1000;
  const point = destinationPoint(spec.to, bearing, coasted);
  return {
    lat: point.lat,
    lon: point.lon,
    s: null,
    bearing,
    coasting: true,
    holding: elapsedMs > coastMs,
    standing: false,
  };
}

/**
 * Samples one fix interval at playback time: linear glide along the shape or GPS
 * line over the real interval, standing ease-out clamped to the drift limit,
 * then brief coasting when the next fix is late before holding.
 */
function sampleAfterTarget(
  spec: IntervalSpec,
  elapsedMs: number,
  coastMs: number,
  driftLimitM: number
): SampledPath {
  if (spec.standing) {
    const anchor = spec.anchor ?? spec.from;
    const clamped = clampToAnchor(anchor, spec.to.lat, spec.to.lon, driftLimitM);
    return {
      lat: clamped.lat,
      lon: clamped.lon,
      s: spec.to.s,
      bearing: spec.to.bearing,
      coasting: false,
      holding: true,
      standing: true,
    };
  }
  const coasted =
    spec.mode === "shape"
      ? coastShape(spec, elapsedMs, coastMs)
      : coastGps(spec, elapsedMs, coastMs);
  return coasted ?? holdAt(spec.to, false);
}

function sampleDuringTarget(
  spec: IntervalSpec,
  u: number,
  driftLimitM: number
): SampledPath {
  if (spec.standing) return sampleStanding(spec, u, driftLimitM);
  const sampled = spec.mode === "shape" ? shapeSample(spec, u) : null;
  return sampled ?? gpsSample(spec, u);
}

export function interpolateInterval(
  spec: IntervalSpec,
  playbackMs: number,
  coastMs = DEFAULT_COAST_MS,
  driftLimitM = 3
): SampledPath {
  const duration = spec.toTimeMs - spec.fromTimeMs;
  if (!(duration > 0)) return holdAt(spec.to, spec.standing);
  const elapsed = playbackMs - spec.toTimeMs;
  if (elapsed > 0) return sampleAfterTarget(spec, elapsed, coastMs, driftLimitM);
  const u = clamp((playbackMs - spec.fromTimeMs) / duration, 0, 1);
  return sampleDuringTarget(spec, u, driftLimitM);
}

/** Interpolates between two points without shape geometry (GPS fallback). */
export function interpolateLinear(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  u: number
): { lat: number; lon: number } {
  return lerpLatLon(from, to, clamp(u, 0, 1));
}
