import type { CDPSession, Page } from "@playwright/test";

export interface Point {
  x: number;
  y: number;
}

interface TouchPoint {
  x: number;
  y: number;
  id: number;
}

const MOVE_INTERVAL_MS = 18;

function touchPoint(point: TouchPoint) {
  return { ...point, radiusX: 8, radiusY: 8, force: 0.7 };
}

/**
 * Finds a map canvas area clear of HUD overlays with enough room for a
 * two-finger pinch and rotation around the returned center.
 */
export async function findMapAnchor(page: Page): Promise<Point> {
  const anchor = await page.evaluate(() => {
    const canvas = document.querySelector(
      '[data-testid="bus-map"] canvas.maplibregl-canvas'
    ) as HTMLCanvasElement | null;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const clear = (x: number, y: number) => document.elementFromPoint(x, y) === canvas;
    const spreadX = 72;
    const spreadY = 40;
    for (let y = rect.top + 50; y <= rect.bottom - 50; y += 8) {
      for (let x = rect.left + spreadX + 8; x <= rect.right - spreadX - 8; x += 12) {
        const points = [
          [x, y],
          [x - spreadX, y],
          [x + spreadX, y],
          [x, y - spreadY],
          [x, y + spreadY],
        ];
        if (points.every(([px, py]) => clear(px, py))) return { x, y };
      }
    }
    return null;
  });
  if (!anchor) throw new Error("no clear map canvas area found for touch gestures");
  return anchor;
}

export interface TouchGestures {
  drag(from: Point, to: Point, steps?: number): Promise<void>;
  /** Two-finger pinch; optionally rotates the fingers from angleFrom to angleTo degrees. */
  pinch(
    center: Point,
    fromHalf: number,
    toHalf: number,
    angleFrom?: number,
    angleTo?: number,
    steps?: number
  ): Promise<void>;
  dispose(): Promise<void>;
}

/** Dispatches real chromium touch input through the DevTools protocol. */
export async function createTouchGestures(page: Page): Promise<TouchGestures> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const send = (type: string, touchPoints: TouchPoint[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: touchPoints.map(touchPoint) });
  const pause = () => page.waitForTimeout(MOVE_INTERVAL_MS);

  const twoFingers = (center: Point, half: number, angleDeg: number): TouchPoint[] => {
    const rad = (angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad) * half;
    const dy = Math.sin(rad) * half;
    return [
      { x: center.x - dx, y: center.y - dy, id: 1 },
      { x: center.x + dx, y: center.y + dy, id: 2 },
    ];
  };

  return {
    async drag(from, to, steps = 12) {
      await send("touchStart", [{ ...from, id: 1 }]);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        await send("touchMove", [
          { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, id: 1 },
        ]);
        await pause();
      }
      await send("touchEnd", []);
    },
    async pinch(center, fromHalf, toHalf, angleFrom = 0, angleTo = 0, steps = 12) {
      await send("touchStart", twoFingers(center, fromHalf, angleFrom));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const half = fromHalf + (toHalf - fromHalf) * t;
        const angle = angleFrom + (angleTo - angleFrom) * t;
        await send("touchMove", twoFingers(center, half, angle));
        await pause();
      }
      await send("touchEnd", []);
    },
    async dispose() {
      await cdp.detach();
    },
  };
}
