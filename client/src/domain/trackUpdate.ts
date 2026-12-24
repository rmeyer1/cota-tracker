import type { VehicleFixV2 } from "@shared/contract";
import { recordFixMetric } from "./debugMetrics";
import type { FixEntry, PathPoint, VehicleTrack } from "./motionTypes";
import { classifyFix, type FixVerdict } from "./outliers";
import { snapFix, type SnapResult } from "./snap";
import { projectOntoShape } from "./shape";
import {
  applyNormalFix,
  fixTimeMs,
  pointFromSnap,
  previousSnapContext,
  type FixApplyDeps,
} from "./trackHelpers";

export {
  createVehicleTrack,
  markAbsentTracks,
  type FixApplyDeps,
} from "./trackHelpers";

function fadeAnchor(track: VehicleTrack): PathPoint | null {
  const sampled = track.lastSamplePoint;
  const previous = track.buffer.latest()?.point ?? null;
  if (sampled && previous) {
    return { ...previous, lat: sampled.lat, lon: sampled.lon };
  }
  return previous;
}

function pushIsolatedFix(
  track: VehicleTrack,
  fix: VehicleFixV2,
  timeMs: number,
  kind: FixEntry["kind"],
  crossfade: boolean,
  deps: FixApplyDeps
): void {
  const previousPoint = track.buffer.latest()?.point ?? null;
  const snap = snapFix(fix, null, 0, deps.getShape, deps.config.maxSnapDistanceM);
  const point = pointFromSnap(fix, snap);
  const anchor = kind === "normal" ? null : (fadeAnchor(track) ?? previousPoint);
  if (kind === "reset") track.buffer.clear();
  track.buffer.push({
    fix,
    timeMs,
    point,
    kind,
    interval: null,
    fadeFrom: anchor,
    fadeMs: crossfade && anchor ? deps.config.timings.fadeOverMs : 0,
  });
  track.standAnchor = null;
  recordFixMetric(deps.metrics, snap.snapped);
}

function classifyAgainstPrevious(
  track: VehicleTrack,
  previous: FixEntry,
  fix: VehicleFixV2,
  timeMs: number,
  deps: FixApplyDeps
): FixVerdict {
  const shape = fix.shapeId ? deps.getShape(fix.shapeId) : null;
  const projection = shape ? projectOntoShape(shape, { lat: fix.lat, lon: fix.lon }) : null;
  return classifyFix(
    {
      fix: previous.fix,
      timeMs: previous.timeMs,
      mode: previous.point.mode,
      s: previous.point.s,
      shapeId: previous.point.shapeId,
    },
    fix,
    timeMs,
    projection,
    deps.config.maxSpeedMps,
    deps.config.maxSnapDistanceM
  );
}

function applyResetFix(
  track: VehicleTrack,
  fix: VehicleFixV2,
  timeMs: number,
  verdict: FixVerdict,
  deps: FixApplyDeps
): void {
  deps.metrics.tripChangeCount += 1;
  track.pendingBlend = null;
  if (verdict.fadeOver) {
    deps.metrics.lurchCount += 1;
    deps.metrics.fadeOverCount += 1;
  }
  pushIsolatedFix(track, fix, timeMs, "reset", true, deps);
}

function applyFadeOverFix(
  track: VehicleTrack,
  fix: VehicleFixV2,
  timeMs: number,
  deps: FixApplyDeps
): void {
  deps.metrics.lurchCount += 1;
  deps.metrics.fadeOverCount += 1;
  track.pendingBlend = null;
  pushIsolatedFix(track, fix, timeMs, "fadeOver", true, deps);
}

function applyGlideFix(
  track: VehicleTrack,
  previous: FixEntry,
  fix: VehicleFixV2,
  timeMs: number,
  deps: FixApplyDeps
): void {
  const dtSec = (timeMs - previous.timeMs) / 1000;
  const snap: SnapResult = snapFix(
    fix,
    previousSnapContext(previous),
    dtSec,
    deps.getShape,
    deps.config.maxSnapDistanceM
  );
  applyNormalFix(track, fix, timeMs, snap, deps);
}

/** Applies one vehicle fix to its track: first fix, trip reset, outlier fade-over, or glide. */
export function applyFix(
  track: VehicleTrack,
  fix: VehicleFixV2,
  snapshotTimeMs: number,
  deps: FixApplyDeps
): void {
  const timeMs = fixTimeMs(fix, snapshotTimeMs);
  track.present = true;
  track.goneMs = null;
  track.routeId = fix.routeId;
  const previous = track.buffer.latest();
  if (!previous) {
    track.appearMs = deps.playbackMs;
    pushIsolatedFix(track, fix, timeMs, "normal", false, deps);
    return;
  }
  if (timeMs <= previous.timeMs) return;
  const verdict = classifyAgainstPrevious(track, previous, fix, timeMs, deps);
  if (verdict.kind === "trip-change") {
    applyResetFix(track, fix, timeMs, verdict, deps);
    return;
  }
  if (verdict.fadeOver) {
    applyFadeOverFix(track, fix, timeMs, deps);
    return;
  }
  applyGlideFix(track, previous, fix, timeMs, deps);
}

export type { PathPoint };
