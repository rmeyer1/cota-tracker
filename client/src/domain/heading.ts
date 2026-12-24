import { normalizeHeading, shortestArcDegrees } from "./geo";

export const MAX_TURN_RATE_DEG_PER_S = 180;

export interface HeadingSmoothOptions {
  reducedMotion?: boolean;
  maxTurnRateDegPerSec?: number;
}

export interface HeadingTargets {
  current: number | null;
  target: number | null;
}

/** Shortest-arc heading smoothing capped at ~180 deg/s (default). */
export function smoothHeading(
  current: number | null,
  target: number | null,
  dtMs: number,
  options: HeadingSmoothOptions = {}
): number | null {
  if (target === null || !Number.isFinite(target)) return current;
  const normalizedTarget = normalizeHeading(target);
  if (current === null || options.reducedMotion) return normalizedTarget;
  const rate = Math.max(0, options.maxTurnRateDegPerSec ?? MAX_TURN_RATE_DEG_PER_S);
  const dtSec = Math.max(0, dtMs) / 1000;
  const delta = shortestArcDegrees(current, normalizedTarget);
  if (dtSec <= 0 || rate === 0) return normalizeHeading(current);
  const maxStep = rate * dtSec;
  if (Math.abs(delta) <= maxStep) return normalizedTarget;
  return normalizeHeading(current + Math.sign(delta) * maxStep);
}
