import { describe, expect, it } from "vitest";
import {
  MID_VIEWPORT_FRACTION,
  PEEK_HEIGHT_PX,
  SHEET_DETENTS,
  SNAP_VELOCITY_PX_PER_MS,
  clampSheetHeight,
  detentHeightPx,
  nearestDetent,
  resolveSnap,
  type SheetMetrics,
} from "../../client/src/domain/detents";

const metrics: SheetMetrics = { viewportHeight: 800, safeTop: 20, safeBottom: 34 };

describe("three-detent sheet math", () => {
  it("uses a 148 px peek and 52% viewport mid", () => {
    expect(detentHeightPx("peek", metrics)).toBe(PEEK_HEIGHT_PX);
    expect(detentHeightPx("mid", metrics)).toBeCloseTo(800 * MID_VIEWPORT_FRACTION);
  });

  it("caps full below the viewport with safe areas applied", () => {
    const full = detentHeightPx("full", metrics);
    expect(full).toBe(800 - 20 - 34 - 64);
    expect(full).toBeLessThan(metrics.viewportHeight);
  });

  it("never places mid above full on short viewports", () => {
    const short = { viewportHeight: 240, safeTop: 20, safeBottom: 20 };
    expect(detentHeightPx("mid", short)).toBeLessThanOrEqual(detentHeightPx("full", short));
    expect(detentHeightPx("full", short)).toBeGreaterThanOrEqual(PEEK_HEIGHT_PX);
  });

  it("clamps dragged heights to peek..full", () => {
    expect(clampSheetHeight(10, metrics)).toBe(PEEK_HEIGHT_PX);
    expect(clampSheetHeight(9999, metrics)).toBe(detentHeightPx("full", metrics));
    expect(clampSheetHeight(300, metrics)).toBe(300);
  });

  it("snaps to the nearest detent when velocity is low", () => {
    expect(nearestDetent(150, metrics)).toBe("peek");
    expect(nearestDetent(420, metrics)).toBe("mid");
    expect(nearestDetent(700, metrics)).toBe("full");
    expect(resolveSnap({ detent: "peek", heightPx: 420, velocity: 0.01, ...metrics })).toBe("mid");
  });

  it("advances one detent on a fast upward flick and retreats on a fast downward flick", () => {
    const fastUp = SNAP_VELOCITY_PX_PER_MS + 0.1;
    const fastDown = -(SNAP_VELOCITY_PX_PER_MS + 0.1);
    expect(resolveSnap({ detent: "peek", heightPx: 160, velocity: fastUp, ...metrics })).toBe("mid");
    expect(resolveSnap({ detent: "mid", heightPx: 300, velocity: fastUp, ...metrics })).toBe("full");
    expect(resolveSnap({ detent: "full", heightPx: 700, velocity: fastUp, ...metrics })).toBe("full");
    expect(resolveSnap({ detent: "full", heightPx: 700, velocity: fastDown, ...metrics })).toBe("mid");
    expect(resolveSnap({ detent: "peek", heightPx: 150, velocity: fastDown, ...metrics })).toBe("peek");
  });

  it("orders detents from peek to full", () => {
    expect(SHEET_DETENTS).toEqual(["peek", "mid", "full"]);
  });
});
