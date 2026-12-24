export interface SdfIconImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

const ICON_SIZE = 32;
const SDF_RADIUS = 8;
const SDF_CUTOFF = 0.25;
const SDF_BASE = 255 * (1 - SDF_CUTOFF);
const SDF_SCALE = 255 / SDF_RADIUS;

const CENTER_X = 16;
const NOSE_TIP_Y = 3.5;
const NOSE_BASE_Y = 15.5;
const NOSE_HALF_BASE = 4.6;
const BODY_Y = 18.5;
const BODY_RADIUS = 5.2;

interface Point {
  x: number;
  y: number;
}

const NOSE: readonly [Point, Point, Point] = [
  { x: CENTER_X, y: NOSE_TIP_Y },
  { x: CENTER_X - NOSE_HALF_BASE, y: NOSE_BASE_Y },
  { x: CENTER_X + NOSE_HALF_BASE, y: NOSE_BASE_Y },
];

function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function cross(a: Point, b: Point, p: Point): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function insideTriangle(p: Point): boolean {
  const a = cross(NOSE[0], NOSE[1], p);
  const b = cross(NOSE[1], NOSE[2], p);
  const c = cross(NOSE[2], NOSE[0], p);
  return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
}

function triangleSdf(p: Point): number {
  const dist = Math.min(
    segmentDistance(p, NOSE[0], NOSE[1]),
    segmentDistance(p, NOSE[1], NOSE[2]),
    segmentDistance(p, NOSE[2], NOSE[0])
  );
  return insideTriangle(p) ? -dist : dist;
}

function bodySdf(p: Point): number {
  return Math.hypot(p.x - CENTER_X, p.y - BODY_Y) - BODY_RADIUS;
}

/** Bus puck = round body plus a forward-pointing nose, encoded as a signed distance field. */
export function puckSdfDistance(x: number, y: number): number {
  const point = { x, y };
  return Math.min(bodySdf(point), triangleSdf(point));
}

function encodeSdf(distancePx: number): number {
  const raw = SDF_BASE - SDF_SCALE * distancePx;
  return Math.max(0, Math.min(255, Math.round(raw)));
}

/**
 * Builds the RGBA buffer registered with `map.addImage(..., { sdf: true })`.
 * The alpha channel holds signed distance so `icon-color` can tint the puck per
 * route and the shape stays crisp at every zoom level.
 */
export function createBusPuckImage(): SdfIconImage {
  const data = new Uint8ClampedArray(ICON_SIZE * ICON_SIZE * 4);
  for (let y = 0; y < ICON_SIZE; y++) {
    for (let x = 0; x < ICON_SIZE; x++) {
      const distance = puckSdfDistance(x + 0.5, y + 0.5);
      data[(y * ICON_SIZE + x) * 4 + 3] = encodeSdf(distance);
    }
  }
  return { width: ICON_SIZE, height: ICON_SIZE, data };
}
