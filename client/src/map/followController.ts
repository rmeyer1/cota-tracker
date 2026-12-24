import type { MapLibreMap } from "maplibre-gl";
import {
  followCameraFor,
  isUserGesture,
  needsFollowRecenter,
  screenOffsetPx,
  type CameraView,
  type FollowFix,
  type FollowGestureEvent,
} from "@/domain/followMode";

const RESTORE_DURATION_MS = 500;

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
    pitch: map.getPitch(),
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

  const stop = () => {
    active = false;
  };

  const handleMoveStart = (event: FollowGestureEvent) => {
    if (!active || !isUserGesture(event)) return;
    stop();
    savedView = null;
    onUserPan();
  };

  const start = (fix: FollowFix) => {
    if (!active && !savedView) savedView = currentView(map);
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
    map.easeTo({
      center: view.center,
      zoom: view.zoom,
      pitch: view.pitch,
      duration: isReducedMotion() ? 0 : RESTORE_DURATION_MS,
    });
  };

  map.on("movestart", handleMoveStart);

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
      map.off("movestart", handleMoveStart);
    },
    isFollowing: () => active,
  };
}
