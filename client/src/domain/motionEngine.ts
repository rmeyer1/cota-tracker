import type { VehiclesSnapshotV2 } from "@shared/contract";
import {
  createMotionMetrics,
  snapshotMetrics,
  type MotionDebugMetrics,
  type MotionMetricsState,
} from "./debugMetrics";
import {
  resolveMotionConfig,
  type MotionConfig,
  type MotionEngineOptions,
} from "./motionConfig";
import type { TrackSample, VehicleTrack } from "./motionTypes";
import { createPlaybackClock, type PlaybackClockOptions } from "./playbackClock";
import { createShapeStore, type ShapeSource, type ShapeStore } from "./shapeStore";
import { isTrackRetired, sampleTrack } from "./trackSample";
import {
  applyFix,
  createVehicleTrack,
  markAbsentTracks,
  type FixApplyDeps,
} from "./trackUpdate";

export interface MotionEngineOptionsWithShapes extends MotionEngineOptions {
  shapes?: ShapeSource | null;
  playback?: PlaybackClockOptions;
  shapeStore?: ShapeStore;
}

export interface MotionEngine {
  readonly config: MotionConfig;
  readonly shapes: ShapeStore;
  updateTracks(snapshot: VehiclesSnapshotV2): void;
  sampleTracks(nowMs: number): TrackSample[];
  setShapes(source: ShapeSource | null): void;
  setReducedMotion(reduced: boolean): void;
  setLiveMode(live: boolean): void;
  debugMetrics(): MotionDebugMetrics;
  reset(): void;
}

interface EngineState {
  tracks: Map<string, VehicleTrack>;
  reducedMotion: boolean;
}

function newestFixMs(snapshot: VehiclesSnapshotV2): number {
  let newest = 0;
  for (const fix of snapshot.vehicles) {
    if (fix.timestamp <= 0) continue;
    const ms = fix.timestamp * 1000;
    if (ms > newest) newest = ms;
  }
  return newest > 0 ? newest : snapshot.serverTime;
}

function applySnapshot(
  state: EngineState,
  snapshot: VehiclesSnapshotV2,
  config: MotionConfig,
  shapes: ShapeStore,
  metrics: MotionMetricsState,
  playbackMs: number
): void {
  const deps: FixApplyDeps = {
    config,
    getShape: (id) => shapes.get(id),
    metrics,
    playbackMs,
  };
  const seen = new Set<string>();
  for (const fix of snapshot.vehicles) {
    seen.add(fix.id);
    let track = state.tracks.get(fix.id);
    if (!track) {
      track = createVehicleTrack(fix.id, fix.routeId, config.fixBufferCapacity);
      state.tracks.set(fix.id, track);
    }
    applyFix(track, fix, snapshot.serverTime, deps);
  }
  markAbsentTracks(state.tracks, seen, playbackMs);
  for (const [id, track] of state.tracks) {
    if (isTrackRetired(track, playbackMs, config)) state.tracks.delete(id);
  }
}

export function createMotionEngine(options: MotionEngineOptionsWithShapes = {}): MotionEngine {
  const config = resolveMotionConfig(options);
  const shapes = options.shapeStore ?? createShapeStore(options.shapes ?? null);
  const clock = createPlaybackClock(options.playback);
  const metrics: MotionMetricsState = createMotionMetrics();
  const state: EngineState = { tracks: new Map(), reducedMotion: config.reducedMotion };

  const updateTracks = (snapshot: VehiclesSnapshotV2): void => {
    clock.sync(snapshot.serverTime, newestFixMs(snapshot));
    const playbackMs = clock.playbackTime(snapshot.serverTime);
    applySnapshot(state, snapshot, config, shapes, metrics, playbackMs);
  };

  const sampleTracks = (nowMs: number): TrackSample[] => {
    if (!clock.isSynced()) return [];
    const playbackMs = clock.playbackTime(nowMs);
    const context = { config, reducedMotion: state.reducedMotion };
    const out: TrackSample[] = [];
    for (const track of state.tracks.values()) {
      const sample = sampleTrack(track, playbackMs, context);
      if (sample) out.push(sample);
    }
    return out;
  };

  return {
    config,
    shapes,
    updateTracks,
    sampleTracks,
    setShapes: (source) => shapes.setShapes(source),
    setReducedMotion: (reduced) => {
      state.reducedMotion = reduced;
    },
    setLiveMode: (live) => clock.setMode(live ? "live" : "delayed"),
    debugMetrics: () => snapshotMetrics(metrics),
    reset() {
      state.tracks.clear();
      clock.reset();
      Object.assign(metrics, createMotionMetrics());
    },
  };
}
