import type { MapLibreMap } from "maplibre-gl";
import {
  followCameraFor,
  isUserGesture,
  needsFollowRecenter,
  screenOffsetPx,
  type FollowFix,
  type FollowGestureEvent,
} from "@/domain/followMode";

export interface FollowController {
  start(fix: FollowFix): void;
  update(fix: FollowFix): void;
  stop(): void;
  destroy(): void;
  isFollowing(): boolean;
}

function canvasSize(map: MapLibreMap): { width: number; height: number } {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth || canvas.width, height: canvas.clientHeight || canvas.height };
}

/**
 * Keeps the followed vehicle within 20 px of the map center. Programmatic
 * camera moves carry no originalEvent; real user gestures end follow mode.
 */
export function createFollowController(
  map: MapLibreMap,
  onUserPan: () => void
): FollowController {
  let active = false;

  const stop = () => {
    active = false;
  };

  const handleMoveStart = (event: FollowGestureEvent) => {
    if (!active || !isUserGesture(event)) return;
    stop();
    onUserPan();
  };

  const start = (fix: FollowFix) => {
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

  map.on("movestart", handleMoveStart);

  return {
    start,
    update,
    stop,
    destroy() {
      active = false;
      map.off("movestart", handleMoveStart);
    },
    isFollowing: () => active,
  };
}
