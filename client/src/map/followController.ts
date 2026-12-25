import type { MapLibreMap } from "maplibre-gl";
import {
  followCameraFor,
  isUserGesture,
  needsFollowRecenter,
  normalizePreFollowPitch,
  screenOffsetPx,
  type CameraView,
  type FollowFix,
  type FollowGestureEvent,
} from "@/domain/followMode";

const RESTORE_DURATION_MS = 500;
const PITCH_EPSILON_DEG = 0.05;

export interface FollowController {
  start(fix: FollowFix): void;
  update(fix: FollowFix): void;
  /** Ends follow and restores the camera saved before follow began. */
  exit(): void;
  /** Ends follow silently, e.g. before starting another vehicle or on destroy. */
  stop(): void;
  destroy(): void;
  isFollowing(): boolean;
}

interface PitchRestorer {
  pending: () => number | null;
  reset: (pitch: number) => void;
  begin: (pitch: number) => void;
  clear: () => void;
  restore: () => void;
}

interface FollowState {
  active: boolean;
  savedView: CameraView | null;
}

function canvasSize(map: MapLibreMap): { width: number; height: number } {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth || canvas.width, height: canvas.clientHeight || canvas.height };
}

function currentView(map: MapLibreMap): CameraView {
  const center = map.getCenter();
  return {
    center: [center.lng, center.lat],
    zoom: map.getZoom(),
    pitch: normalizePreFollowPitch(map.getPitch()),
  };
}

/**
 * Restores pitch after follow exits. The first pass eases; if another camera
 * move interrupts that ease, the pitch snaps to its target so a programmatic
 * move or a fresh gesture cannot leave the map tilted.
 */
function createPitchRestorer(
  map: MapLibreMap,
  durationFor: (baseMs: number) => number
): PitchRestorer {
  let target: number | null = null;
  let easing = false;

  const clear = () => {
    target = null;
    easing = false;
  };

  const restore = () => {
    if (target === null) return;
    const value = target;
    if (Math.abs(map.getPitch() - value) <= PITCH_EPSILON_DEG) {
      clear();
      return;
    }
    if (easing) {
      clear();
      map.jumpTo({ pitch: value });
      return;
    }
    easing = true;
    map.easeTo({ pitch: value, duration: durationFor(RESTORE_DURATION_MS) });
  };

  return {
    pending: () => target,
    reset(pitch) {
      clear();
      target = pitch;
    },
    begin(pitch) {
      clear();
      target = pitch;
      easing = true;
    },
    clear,
    restore,
  };
}

function savedViewFor(map: MapLibreMap, pitch: PitchRestorer): CameraView {
  const view = currentView(map);
  const pending = pitch.pending();
  return { ...view, pitch: pending !== null ? normalizePreFollowPitch(pending) : view.pitch };
}

function handleGesture(
  state: FollowState,
  pitch: PitchRestorer,
  event: FollowGestureEvent,
  onUserPan: () => void
): void {
  if (!state.active || !isUserGesture(event)) return;
  const targetPitch = state.savedView ? state.savedView.pitch : 0;
  state.savedView = null;
  state.active = false;
  pitch.reset(targetPitch);
  onUserPan();
}

function endFollow(
  map: MapLibreMap,
  state: FollowState,
  pitch: PitchRestorer,
  durationFor: (baseMs: number) => number
): void {
  if (!state.active && !state.savedView) return;
  state.active = false;
  restoreSavedView(map, state, pitch, durationFor);
}

function beginFollow(
  map: MapLibreMap,
  state: FollowState,
  pitch: PitchRestorer,
  fix: FollowFix
): void {
  if (!state.active && !state.savedView) state.savedView = savedViewFor(map, pitch);
  pitch.clear();
  state.active = true;
  const camera = followCameraFor(fix, map.getZoom(), map.getPitch());
  map.jumpTo({ center: camera.center, zoom: camera.zoom, pitch: camera.pitch });
}

function recenterFollow(map: MapLibreMap, state: FollowState, fix: FollowFix): void {
  if (!state.active) return;
  const projected = map.project([fix.lon, fix.lat]);
  if (!needsFollowRecenter(screenOffsetPx(projected, canvasSize(map)))) return;
  map.jumpTo({ center: [fix.lon, fix.lat] });
}

function restoreSavedView(
  map: MapLibreMap,
  state: FollowState,
  pitch: PitchRestorer,
  durationFor: (baseMs: number) => number
): void {
  const view = state.savedView;
  state.savedView = null;
  if (!view) return;
  pitch.begin(view.pitch);
  map.easeTo({
    center: view.center,
    zoom: view.zoom,
    pitch: view.pitch,
    duration: durationFor(RESTORE_DURATION_MS),
  });
}

/**
 * Keeps the followed vehicle within 20 px of the map center. Programmatic
 * camera moves carry no originalEvent; real user gestures end follow mode.
 */
export function createFollowController(
  map: MapLibreMap,
  onUserPan: () => void,
  isReducedMotion: () => boolean = () => false
): FollowController {
  const state: FollowState = { active: false, savedView: null };
  const durationFor = (baseMs: number): number => (isReducedMotion() ? 0 : baseMs);
  const pitch = createPitchRestorer(map, durationFor);
  const handleMoveStart = (event: FollowGestureEvent) =>
    handleGesture(state, pitch, event, onUserPan);
  const handleMoveEnd = () => {
    if (!state.active) pitch.restore();
  };

  map.on("movestart", handleMoveStart);
  map.on("moveend", handleMoveEnd);

  return {
    start: (fix) => beginFollow(map, state, pitch, fix),
    update: (fix) => recenterFollow(map, state, fix),
    exit: () => endFollow(map, state, pitch, durationFor),
    stop() {
      state.active = false;
    },
    destroy() {
      state.active = false;
      state.savedView = null;
      pitch.clear();
      map.off("movestart", handleMoveStart);
      map.off("moveend", handleMoveEnd);
    },
    isFollowing: () => state.active,
  };
}
