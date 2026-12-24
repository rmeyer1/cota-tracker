import { clamp } from "./geo";

export const DEFAULT_FADE_IN_MS = 1500;
export const DEFAULT_FADE_OUT_MS = 1500;
export const DEFAULT_FADE_OVER_MS = 1200;
export const MIN_FADE_OVER_MS = 600;
export const MAX_FADE_OVER_MS = 3000;
export const DEFAULT_BLEND_MS = 1200;
export const MIN_BLEND_MS = 600;
export const MAX_BLEND_MS = 3000;

export interface LifecycleTimings {
  fadeInMs: number;
  fadeOutMs: number;
  fadeOverMs: number;
  blendMs: number;
}

export function smoothstep(u: number): number {
  const t = clamp(u, 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(u: number): number {
  const inv = 1 - clamp(u, 0, 1);
  return 1 - inv * inv * inv;
}

export function fadeInAlpha(elapsedMs: number, durationMs: number): number {
  if (!(durationMs > 0)) return elapsedMs >= 0 ? 1 : 0;
  return clamp(elapsedMs / durationMs, 0, 1);
}

export function fadeOutAlpha(elapsedMs: number, durationMs: number): number {
  if (!(durationMs > 0)) return elapsedMs >= 0 ? 0 : 1;
  return 1 - clamp(elapsedMs / durationMs, 0, 1);
}

/** Fade-over crossfade: 1 at the old point, 0 at the midpoint, 1 at the new point. */
export function fadeOverAlpha(progress: number): number {
  const p = clamp(progress, 0, 1);
  return Math.abs(2 * p - 1);
}

export function clampBlendMs(ms: number | undefined): number {
  if (ms === undefined || !Number.isFinite(ms)) return DEFAULT_BLEND_MS;
  return clamp(ms, MIN_BLEND_MS, MAX_BLEND_MS);
}

export function clampFadeOverMs(ms: number | undefined): number {
  if (ms === undefined || !Number.isFinite(ms)) return DEFAULT_FADE_OVER_MS;
  return clamp(ms, MIN_FADE_OVER_MS, MAX_FADE_OVER_MS);
}

export function resolveTimings(partial: Partial<LifecycleTimings> = {}): LifecycleTimings {
  const fadeIn = partial.fadeInMs;
  const fadeOut = partial.fadeOutMs;
  return {
    fadeInMs: Number.isFinite(fadeIn) ? Math.max(0, fadeIn as number) : DEFAULT_FADE_IN_MS,
    fadeOutMs: Number.isFinite(fadeOut) ? Math.max(0, fadeOut as number) : DEFAULT_FADE_OUT_MS,
    fadeOverMs: clampFadeOverMs(partial.fadeOverMs),
    blendMs: clampBlendMs(partial.blendMs),
  };
}

/** Whether playback has fallen into the trailing crossfade window of a transition. */
export function fadeOverProgress(
  playbackMs: number,
  toTimeMs: number,
  fadeOverMs: number
): number | null {
  if (!(fadeOverMs > 0)) return playbackMs >= toTimeMs ? 1 : null;
  const start = toTimeMs - fadeOverMs;
  if (playbackMs < start) return null;
  return clamp((playbackMs - start) / fadeOverMs, 0, 1);
}
