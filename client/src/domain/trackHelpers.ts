import type { VehicleFixV2 } from "@shared/contract";
import { createFixBuffer } from "./fixBuffer";
import { recordFixMetric, type MotionMetricsState } from "./debugMetrics";
import { clamp, distanceMeters, haversineMeters } from "./geo";
import type { MotionConfig } from "./motionConfig";
import { MAX_GLIDE_MS, MIN_GLIDE_MS } from "./motionTypes";
import type {
  FixEntry,
  IntervalSpec,
  PathPoint,
  StandingAnchor,
  VehicleTrack,
} from "./motionTypes";
import type { ShapeGetter, SnapPrevious, SnapResult } from "./snap";
import type { PreparedShape } from "./shape";

export interface FixApplyDeps {
  config: MotionConfig;
  getShape: ShapeGetter;
  metrics: MotionMetricsState;
  playbackMs: number;
}

export function createVehicleTrack(id: string, routeId: string, capacity: number): VehicleTrack {
  return {
    id,
    routeId,
    present: true,
    buffer: createFixBuffer<FixEntry>(capacity),
    appearMs: 0,
    goneMs: null,
    standAnchor: null,
    pendingBlend: null,
    heading: null,
    lastPlaybackMs: null,
    lastSamplePoint: null,
  };
}

export function fixTimeMs(fix: VehicleFixV2, snapshotTimeMs: number): number {
  return fix.timestamp > 0 ? fix.timestamp * 1000 : snapshotTimeMs;
}

export function pointFromSnap(fix: VehicleFixV2, snap: SnapResult): PathPoint {
  if (snap.snapped && snap.s !== null && snap.shapeId !== null) {
    return {
      lat: snap.lat,
      lon: snap.lon,
      mode: "shape",
      s: snap.s,
      shapeId: snap.shapeId,
      bearing: snap.tangentBearing,
    };
  }
  return {
    lat: fix.lat,
    lon: fix.lon,
    mode: "gps",
    s: null,
    shapeId: null,
    bearing: fix.bearing,
  };
}

export function previousSnapContext(previous: FixEntry): SnapPrevious | null {
  const point = previous.point;
  if (point.mode !== "shape" || point.s === null) return null;
  return { mode: "shape", shapeId: point.shapeId, s: point.s };
}

function sharedShape(
  previousPoint: PathPoint | null,
  nextPoint: PathPoint,
  getShape: ShapeGetter
): PreparedShape | null {
  if (!previousPoint || previousPoint.mode !== "shape" || nextPoint.mode !== "shape") {
    return null;
  }
  if (previousPoint.shapeId === null || previousPoint.shapeId !== nextPoint.shapeId) return null;
  return getShape(previousPoint.shapeId);
}

function standAnchorFor(
  track: VehicleTrack,
  previousPoint: PathPoint,
  standing: boolean
): StandingAnchor | null {
  if (!standing) return null;
  if (track.standAnchor) return track.standAnchor;
  return {
    lat: previousPoint.lat,
    lon: previousPoint.lon,
    s: previousPoint.s,
    shapeId: previousPoint.shapeId,
  };
}

function clampToAnchor(anchor: StandingAnchor, point: PathPoint, limitM: number): PathPoint {
  const dist = haversineMeters(anchor.lat, anchor.lon, point.lat, point.lon);
  if (dist <= limitM || dist <= 0) return point;
  const ratio = limitM / dist;
  return {
    ...point,
    lat: anchor.lat + (point.lat - anchor.lat) * ratio,
    lon: anchor.lon + (point.lon - anchor.lon) * ratio,
  };
}

export function buildInterval(
  previousEntry: FixEntry,
  point: PathPoint,
  timeMs: number,
  standing: boolean,
  anchor: StandingAnchor | null,
  getShape: ShapeGetter
): IntervalSpec {
  const previousPoint = previousEntry.point;
  const shape = sharedShape(previousPoint, point, getShape);
  const moved = distanceMeters(previousPoint, point);
  const rawDuration = Math.max(0, timeMs - previousEntry.timeMs);
  const durationMs = clamp(rawDuration, MIN_GLIDE_MS, MAX_GLIDE_MS);
  const coastSpeedMps = !standing && durationMs > 0 ? moved / (durationMs / 1000) : 0;
  return {
    from: previousPoint,
    to: point,
    fromTimeMs: previousEntry.timeMs,
    toTimeMs: timeMs,
    mode: shape ? "shape" : "gps",
    standing,
    anchor: standing ? anchor : null,
    coastSpeedMps,
    shape,
  };
}

/** Adds a normal glide fix: standing anchor/clamp, interval metadata and re-plan blend origin. */
export function applyNormalFix(
  track: VehicleTrack,
  fix: VehicleFixV2,
  timeMs: number,
  snap: SnapResult,
  deps: FixApplyDeps
): void {
  const previousEntry = track.buffer.latest();
  if (!previousEntry) return;
  const previousPoint = previousEntry.point;
  let point = pointFromSnap(fix, snap);
  const moveM = haversineMeters(previousEntry.fix.lat, previousEntry.fix.lon, fix.lat, fix.lon);
  const standing = moveM < deps.config.standingDistanceM;
  const anchor = standAnchorFor(track, previousPoint, standing);
  if (standing && anchor) point = clampToAnchor(anchor, point, deps.config.standingDriftLimitM);
  if (standing && previousEntry.interval && !previousEntry.interval.standing) {
    deps.metrics.deadStopCount += 1;
  }
  track.standAnchor = anchor;
  const interval = buildInterval(previousEntry, point, timeMs, standing, anchor, deps.getShape);
  track.pendingBlend =
    previousPoint.mode !== point.mode
      ? {
          from: { lat: previousPoint.lat, lon: previousPoint.lon },
          startPlaybackMs: previousEntry.timeMs,
          durationMs: deps.config.timings.blendMs,
        }
      : null;
  track.buffer.push({
    fix,
    timeMs,
    point,
    kind: "normal",
    interval,
    fadeFrom: null,
    fadeMs: 0,
  });
  recordFixMetric(deps.metrics, snap.snapped);
}

/** Marks vehicles absent from the latest snapshot as gone so sampling fades them out. */
export function markAbsentTracks(
  tracks: Map<string, VehicleTrack>,
  seen: Set<string>,
  playbackMs: number
): void {
  for (const track of tracks.values()) {
    if (track.present && !seen.has(track.id)) {
      track.present = false;
      track.goneMs = playbackMs;
    }
  }
}
