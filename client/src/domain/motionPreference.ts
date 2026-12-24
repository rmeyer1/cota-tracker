/** Returns an effective transition duration: 0 when reduced motion is preferred. */
export function effectiveDuration(durationMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0;
}

/** Whether a map camera operation should animate instead of jumping. */
export function shouldAnimateCamera(reducedMotion: boolean): boolean {
  return !reducedMotion;
}
