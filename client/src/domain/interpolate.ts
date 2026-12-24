import {
  bearingDegrees,
  clamp,
  destinationPoint,
  haversineMeters,
  lerpLatLon,
} from "./geo";
import { easeOutCubic } from "./lifecycle";
import {
  MAX_GLIDE_MS,
  MIN_GLIDE_MS,
  type IntervalSpec,
  type PathPoint,
  type StandingAnchor,
} from "./motionTypes";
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

function standingShapeSample(spec: IntervalSpec, eased: number, driftLimitM: number): SampledPath | null {
  const shape = spec.shape;
  const anchorS = spec.anchor?.s ?? spec.from.s;
  const toS = spec.to.s;
  if (!shape || anchorS === null || toS === null) return null;
  const targetS = anchorS + (toS - anchorS) * eased;
  const s = clamp(
    clamp(targetS, anchorS - driftLimitM, anchorS + driftLimitM),
    0,
    shape.totalM
  );
  const point = pointAtDistance(shape, s);
  return {
    lat: point.lat,
    lon: point.lon,
    s,
    bearing: shapeTangent(shape, s),
    coasting: false,
    holding: false,
    standing: true,
  };
}

function sampleStanding(spec: IntervalSpec, u: number, driftLimitM: number): SampledPath {
  const eased = easeOutCubic(u);
  if (spec.mode === "shape") {
    const shaped = standingShapeSample(spec, eased, driftLimitM);
    if (shaped) return shaped;
  }
  const anchor = spec.anchor ?? spec.from;
  const target = lerpLatLon(anchor, spec.to, eased);
  const clamped = clampToAnchor(anchor, target.lat, target.lon, driftLimitM);
  return { ...holdAt({ ...spec.to, ...clamped }, true), holding: false, s: spec.to.s };
}

function coastShape(spec: IntervalSpec, coastM: number, elapsedMs: number, coastMs: number): SampledPath | null {
  const shape = spec.shape;
  const fromS = spec.from.s;
  const toS = spec.to.s;
  if (!shape || fromS === null || toS === null) return null;
  const direction = Math.sign(toS - fromS) || 1;
  const s = clamp(toS + direction * coastM, 0, shape.totalM);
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

function coastGps(spec: IntervalSpec, coastM: number, elapsedMs: number, coastMs: number): SampledPath | null {
  const bearing = gpsBearing(spec);
  if (bearing === null) return null;
  const point = destinationPoint(spec.to, bearing, coastM);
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

function coastPath(spec: IntervalSpec, elapsedMs: number, coastMs: number): SampledPath | null {
  const speed = spec.coastSpeedMps;
  if (!(speed > MIN_COAST_SPEED_MPS)) return null;
  const coastM = (speed * Math.min(elapsedMs, coastMs)) / 1000;
  const sample =
    spec.mode === "shape"
      ? coastShape(spec, coastM, elapsedMs, coastMs)
      : coastGps(spec, coastM, elapsedMs, coastMs);
  return sample;
}

function sampleAfterTarget(spec: IntervalSpec, elapsedMs: number, coastMs: number, driftLimitM: number): SampledPath {
  if (spec.standing) {
    const anchor = spec.anchor ?? spec.from;
    const clamped = clampToAnchor(anchor, spec.to.lat, spec.to.lon, driftLimitM);
    return { ...holdAt({ ...spec.to, ...clamped }, true) };
  }
  return coastPath(spec, elapsedMs, coastMs) ?? holdAt(spec.to, false);
}

function sampleDuringTarget(spec: IntervalSpec, u: number, driftLimitM: number): SampledPath {
  if (spec.standing) return sampleStanding(spec, u, driftLimitM);
  const sampled = spec.mode === "shape" ? shapeSample(spec, u) : null;
  return sampled ?? gpsSample(spec, u);
}

/**
 * Samples one fix interval at playback time: linear glide along the shape or GPS
 * line over the real interval, standing ease-out clamped to the drift limit,
 * then brief coasting when the next fix is late before holding.
 */
export function interpolateInterval(
  spec: IntervalSpec,
  playbackMs: number,
  coastMs = DEFAULT_COAST_MS,
  driftLimitM = 3
): SampledPath {
  const rawDuration = spec.toTimeMs - spec.fromTimeMs;
  if (!(rawDuration > 0)) return holdAt(spec.to, spec.standing);
  const duration = clamp(rawDuration, MIN_GLIDE_MS, MAX_GLIDE_MS);
  const elapsed = playbackMs - (spec.fromTimeMs + duration);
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
