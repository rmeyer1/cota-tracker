export const FOLLOW_MAX_OFFSET_PX = 20;
export const FOLLOW_PITCH_DEG = 55;
export const FOLLOW_MIN_ZOOM = 15.5;

export interface FollowFix {
  lon: number;
  lat: number;
}

export interface FollowCamera {
  center: [number, number];
  zoom: number;
  pitch: number;
}

export interface FollowGestureEvent {
  originalEvent?: unknown;
}

/**
 * Programmatic camera moves emit map events without an originalEvent; real
 * drags, wheels and touch gestures always carry one, so only those exit follow.
 */
export function isUserGesture(event: FollowGestureEvent | null | undefined): boolean {
  return Boolean(event?.originalEvent);
}

export interface CameraView {
  center: [number, number];
  zoom: number;
  pitch: number;
}

/** Camera state saved before following so exiting can restore the normal view. */
export interface FollowSavedView {
  camera: CameraView;
  durationMs: number;
}

/**
 * Follow always tilts the map, and gestures cannot pitch it back. A saved
 * pre-follow pitch at or above the follow angle is residue from an earlier
 * follow, so it must restore flat rather than preserve the stuck perspective.
 */
export function normalizePreFollowPitch(pitch: number): number {
  if (!Number.isFinite(pitch) || pitch <= 0) return 0;
  return pitch >= FOLLOW_PITCH_DEG - 0.5 ? 0 : pitch;
}

export function followCameraFor(
  fix: FollowFix,
  currentZoom: number,
  currentPitch: number
): FollowCamera {
  const zoom = Number.isFinite(currentZoom) ? Math.max(currentZoom, FOLLOW_MIN_ZOOM) : FOLLOW_MIN_ZOOM;
  const pitch = Number.isFinite(currentPitch) ? Math.max(currentPitch, FOLLOW_PITCH_DEG) : FOLLOW_PITCH_DEG;
  return { center: [fix.lon, fix.lat], zoom, pitch };
}

/** Pixel distance between the vehicle's projected screen point and map center. */
export function screenOffsetPx(
  projected: { x: number; y: number },
  canvas: { width: number; height: number }
): number {
  return Math.hypot(projected.x - canvas.width / 2, projected.y - canvas.height / 2);
}

export function needsFollowRecenter(offsetPx: number): boolean {
  return offsetPx > FOLLOW_MAX_OFFSET_PX;
}

/** Follow mode owns the camera while active; a gesture by the user hands it back. */
export function shouldMaintainFollow(
  active: boolean,
  gesture: FollowGestureEvent | null | undefined
): boolean {
  return active && !isUserGesture(gesture);
}
