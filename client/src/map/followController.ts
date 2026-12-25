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
 * Keeps the followed vehicle within 20 px of the map center. Programmatic
 * camera moves carry no originalEvent; real user gestures end follow mode.
 */
export function createFollowController(
  map: MapLibreMap,
  onUserPan: () => void,
  isReducedMotion: () => boolean = () => false
): FollowController {
  let active = false;
  let savedView: CameraView | null = null;
  let pitchTarget: number | null = null;

  const durationFor = (base: number): number => (isReducedMotion() ? 0 : base);

  const stop = () => {
    active = false;
  };

  const restorePitch = () => {
    if (pitchTarget === null || active) return;
    const target = pitchTarget;
    if (Math.abs(map.getPitch() - target) <= PITCH_EPSILON_DEG) {
      if (pitchTarget === target) pitchTarget = null;
      return;
    }
    map.easeTo({ pitch: target, duration: durationFor(RESTORE_DURATION_MS) });
  };

  const handleMoveStart = (event: FollowGestureEvent) => {
    if (!active || !isUserGesture(event)) return;
    pitchTarget = savedView ? savedView.pitch : 0;
    savedView = null;
    stop();
    onUserPan();
  };

  const handleMoveEnd = () => {
    restorePitch();
  };

  const start = (fix: FollowFix) => {
    if (!active && !savedView) {
      const view = currentView(map);
      savedView = {
        ...view,
        pitch: pitchTarget !== null ? normalizePreFollowPitch(pitchTarget) : view.pitch,
      };
    }
    pitchTarget = null;
    active = true;
    const camera = followCameraFor(fix, map.getZoom(), map.getPitch());
    map.jumpTo({ center: camera.center, zoom: camera.zoom, pitch: camera.pitch });
  };

  const update = (fix: FollowFix) => {
    if (!active) return;
    const projected = map.project([fix.lon, fix.lat]);
    if (!needsFollowRecenter(screenOffsetPx(projected, canvasSize(map)))) return;
    map.jumpTo({ center: [fix.lon, fix.lat] });
  };

  const restore = () => {
    const view = savedView;
    savedView = null;
    if (!view) return;
    pitchTarget = view.pitch;
    map.easeTo({
      center: view.center,
      zoom: view.zoom,
      pitch: view.pitch,
      duration: durationFor(RESTORE_DURATION_MS),
    });
  };

  map.on("movestart", handleMoveStart);
  map.on("moveend", handleMoveEnd);

  return {
    start,
    update,
    exit() {
      if (!active) return;
      active = false;
      restore();
    },
    stop,
    destroy() {
      active = false;
      savedView = null;
      pitchTarget = null;
      map.off("movestart", handleMoveStart);
      map.off("moveend", handleMoveEnd);
    },
    isFollowing: () => active,
  };
}
