import { describe, expect, it } from "vitest";
import { shortestArcDegrees } from "../../client/src/domain/geo";
import { smoothHeading, MAX_TURN_RATE_DEG_PER_S } from "../../client/src/domain/heading";
import {
  DEFAULT_COAST_MS,
  interpolateInterval,
} from "../../client/src/domain/interpolate";
import {
  clampBlendMs,
  clampFadeOverMs,
  easeOutCubic,
  fadeInAlpha,
  fadeOutAlpha,
  fadeOverAlpha,
  fadeOverProgress,
  smoothstep,
  MAX_BLEND_MS,
  MAX_FADE_OVER_MS,
  MIN_BLEND_MS,
  MIN_FADE_OVER_MS,
} from "../../client/src/domain/lifecycle";
import { prepareShape } from "../../client/src/domain/shape";
import type { IntervalSpec, PathPoint } from "../../client/src/domain/motionTypes";
import { T0_MS, makeLineGeometry, pointEastOf } from "./helpers";

const LAT = 40.0;
const LON = -83.0;

function pathAt(s: number, mode: "shape" | "gps" = "shape"): PathPoint {
  const pos = pointEastOf(LAT, LON, s);
  return { lat: pos.lat, lon: pos.lon, mode, s: mode === "shape" ? s : null, shapeId: mode === "shape" ? "shape-1" : null, bearing: 90 };
}

function shapeSpec(standing = false): IntervalSpec {
  const shape = prepareShape(makeLineGeometry(LAT, LON, 2000, 100));
  const from = pathAt(0);
  const to = pathAt(300);
  return {
    from,
    to,
    fromTimeMs: T0_MS,
    toTimeMs: T0_MS + 30_000,
    mode: "shape",
    standing,
    anchor: standing ? { lat: from.lat, lon: from.lon, s: 0, shapeId: "shape-1" } : null,
    coastSpeedMps: 10,
    shape,
  };
}

function gpsSpec(): IntervalSpec {
  const from = pathAt(0, "gps");
  const to = pathAt(300, "gps");
  return {
    from,
    to,
    fromTimeMs: T0_MS,
    toTimeMs: T0_MS + 30_000,
    mode: "gps",
    standing: false,
    anchor: null,
    coastSpeedMps: 10,
    shape: null,
  };
}

describe("interpolate", () => {
  it("glides linearly along the shape over the real fix interval", () => {
    const spec = shapeSpec();
    const quarter = interpolateInterval(spec, T0_MS + 7_500);
    const half = interpolateInterval(spec, T0_MS + 15_000);
    expect(quarter.s).toBeCloseTo(75, 0);
    expect(half.s).toBeCloseTo(150, 0);
    expect(half.coasting).toBe(false);
    expect(half.bearing).toBeCloseTo(90, 0);
  });

  it("coasts for up to ~10 s when the next fix is late, then holds", () => {
    const spec = shapeSpec();
    const coasting = interpolateInterval(spec, spec.toTimeMs + 5_000, DEFAULT_COAST_MS);
    expect(coasting.coasting).toBe(true);
    expect(coasting.holding).toBe(false);
    expect(coasting.s!).toBeGreaterThan(340);
    const held = interpolateInterval(spec, spec.toTimeMs + DEFAULT_COAST_MS + 5_000);
    expect(held.coasting).toBe(true);
    expect(held.holding).toBe(true);
    // Coast stops at 10 s (10 m/s * 10 s = 100 m past the last fix) and holds.
    expect(held.s).toBeCloseTo(spec.to.s! + 100, 0);
  });

  it("holds stationary buses and drifts no more than the limit", () => {
    const spec = shapeSpec(true);
    spec.to = pathAt(20);
    const sample = interpolateInterval(spec, T0_MS + 15_000, DEFAULT_COAST_MS, 3);
    expect(sample.standing).toBe(true);
    expect(sample.lat).toBeCloseTo(spec.from.lat, 6);
  });

  it("interpolates GPS fallback linearly and coasts along the GPS bearing", () => {
    const spec = gpsSpec();
    const half = interpolateInterval(spec, T0_MS + 15_000);
    expect(half.s).toBeNull();
    expect(half.lat).toBeCloseTo((spec.from.lat + spec.to.lat) / 2, 6);
    expect(half.lon).toBeCloseTo((spec.from.lon + spec.to.lon) / 2, 6);
    const coasted = interpolateInterval(spec, spec.toTimeMs + 3_000);
    expect(coasted.coasting).toBe(true);
  });

  it("eases in on standing intervals", () => {
    const spec = shapeSpec(true);
    spec.to = pathAt(4);
    const early = interpolateInterval(spec, T0_MS + 3_000, DEFAULT_COAST_MS, 10);
    const linear = 4 * (3_000 / 30_000);
    expect(early.s!).toBeGreaterThan(linear);
    expect(early.s!).toBeLessThan(4);
  });

});

describe("heading", () => {
  it("smooths heading via shortest arc and caps turn rate at ~180 deg/s", () => {
    expect(smoothHeading(null, 90, 16)).toBe(90);
    expect(smoothHeading(350, 10, 1_000)).toBeCloseTo(10, 6);
    const oneSecond = smoothHeading(0, 180, 1_000) ?? 0;
    expect(Math.abs(shortestArcDegrees(0, oneSecond))).toBeCloseTo(MAX_TURN_RATE_DEG_PER_S, 3);
    const half = smoothHeading(0, 180, 500);
    expect(half).toBeCloseTo(90, 3);
    expect(smoothHeading(10, 200, 16, { reducedMotion: true })).toBe(200);
  });
});

describe("lifecycle", () => {
  it("clamps blend and fade-over durations to 0.6-3 s", () => {
    expect(clampBlendMs(undefined)).toBe(1200);
    expect(clampBlendMs(100)).toBe(MIN_BLEND_MS);
    expect(clampBlendMs(9000)).toBe(MAX_BLEND_MS);
    expect(clampFadeOverMs(100)).toBe(MIN_FADE_OVER_MS);
    expect(clampFadeOverMs(9000)).toBe(MAX_FADE_OVER_MS);
  });

  it("provides smoothstep, ease-out cubic and fade curves", () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(fadeInAlpha(0, 1000)).toBe(0);
    expect(fadeInAlpha(1000, 1000)).toBe(1);
    expect(fadeOutAlpha(0, 1000)).toBe(1);
    expect(fadeOutAlpha(1000, 1000)).toBe(0);
  });

  it("crossfades outliers from 1 down to 0 and back to 1", () => {
    expect(fadeOverAlpha(0)).toBe(1);
    expect(fadeOverAlpha(0.5)).toBe(0);
    expect(fadeOverAlpha(1)).toBe(1);
    expect(fadeOverProgress(700, 2000, 1200)).toBeNull();
    expect(fadeOverProgress(2000, 2000, 1200)).toBe(1);
    expect(fadeOverProgress(1400, 2000, 1200)).toBe(0.5);
  });
});
