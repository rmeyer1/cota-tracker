export const SHEET_DETENTS = ["peek", "mid", "full"] as const;
export type SheetDetent = (typeof SHEET_DETENTS)[number];

export const PEEK_HEIGHT_PX = 148;
export const MID_VIEWPORT_FRACTION = 0.52;
export const FULL_VIEWPORT_GAP_PX = 64;
export const SNAP_VELOCITY_PX_PER_MS = 0.5;

export interface SheetMetrics {
  viewportHeight: number;
  safeTop?: number;
  safeBottom?: number;
}

export interface SheetSnapInput extends SheetMetrics {
  detent: SheetDetent;
  heightPx: number;
  /** Positive means dragging up (height increasing). */
  velocity: number;
}

export function detentHeightPx(detent: SheetDetent, metrics: SheetMetrics): number {
  const safeTop = metrics.safeTop ?? 0;
  const safeBottom = metrics.safeBottom ?? 0;
  const full = Math.max(
    PEEK_HEIGHT_PX,
    metrics.viewportHeight - safeTop - safeBottom - FULL_VIEWPORT_GAP_PX
  );
  const mid = Math.min(
    full,
    Math.max(PEEK_HEIGHT_PX, metrics.viewportHeight * MID_VIEWPORT_FRACTION)
  );
  if (detent === "peek") return PEEK_HEIGHT_PX;
  if (detent === "mid") return mid;
  return full;
}

export function clampSheetHeight(heightPx: number, metrics: SheetMetrics): number {
  const min = detentHeightPx("peek", metrics);
  const max = detentHeightPx("full", metrics);
  return Math.min(max, Math.max(min, heightPx));
}

export function nearestDetent(heightPx: number, metrics: SheetMetrics): SheetDetent {
  let best: SheetDetent = "peek";
  let bestDistance = Infinity;
  for (const detent of SHEET_DETENTS) {
    const distance = Math.abs(detentHeightPx(detent, metrics) - heightPx);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = detent;
    }
  }
  return best;
}

export function resolveSnap(input: SheetSnapInput): SheetDetent {
  const index = SHEET_DETENTS.indexOf(input.detent);
  if (input.velocity >= SNAP_VELOCITY_PX_PER_MS && index < SHEET_DETENTS.length - 1) {
    return SHEET_DETENTS[index + 1];
  }
  if (input.velocity <= -SNAP_VELOCITY_PX_PER_MS && index > 0) {
    return SHEET_DETENTS[index - 1];
  }
  return nearestDetent(input.heightPx, input);
}
