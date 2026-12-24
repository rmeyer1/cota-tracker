import { describe, expect, it } from "vitest";
import { createFixBuffer } from "../../client/src/domain/fixBuffer";
import { destinationPoint, haversineMeters, shortestArcDegrees } from "../../client/src/domain/geo";
import { classifyFix, type OutlierPrevious } from "../../client/src/domain/outliers";
import {
  forwardWindowM,
  snapFix,
  MAX_HEADING_DIFF_DEG,
  MAX_SNAP_DISTANCE_M,
  type ShapeGetter,
} from "../../client/src/domain/snap";
import { prepareShape, projectOntoShape } from "../../client/src/domain/shape";
import { T0_MS, makeFix, makeLineGeometry, pointEastOf } from "./helpers";

const LAT = 40.0;
const LON = -83.0;

function lineGetter(): ShapeGetter {
  const shape = prepareShape(makeLineGeometry(LAT, LON, 2000, 100));
  return (id) => (id === "shape-1" ? shape : null);
}

function fixAt(meters: number, bearing: number | null = 90, extra = {}) {
  const pos = pointEastOf(LAT, LON, meters);
  return makeFix({ lat: pos.lat, lon: pos.lon, bearing, ...extra });
}

describe("fixBuffer", () => {
  it("keeps the newest fixes in order and rejects out-of-order timestamps", () => {
    const buffer = createFixBuffer<{ timeMs: number; tag: string }>(3);
    expect(buffer.push({ timeMs: 10, tag: "a" })).toBe(true);
    expect(buffer.push({ timeMs: 20, tag: "b" })).toBe(true);
    expect(buffer.push({ timeMs: 20, tag: "dup" })).toBe(false);
    expect(buffer.push({ timeMs: 5, tag: "old" })).toBe(false);
    buffer.push({ timeMs: 30, tag: "c" });
    buffer.push({ timeMs: 40, tag: "d" });
    expect(buffer.size()).toBe(3);
    expect(buffer.entries().map((e) => e.tag)).toEqual(["b", "c", "d"]);
    expect(buffer.latest()?.tag).toBe("d");
    expect(buffer.previous()?.tag).toBe("c");
    expect(buffer.first()?.tag).toBe("b");
    buffer.clear();
    expect(buffer.latest()).toBeNull();
  });
});

describe("snap", () => {
  it("snaps a fix close to the shape with agreeing heading", () => {
    const getShape = lineGetter();
    const offset = destinationPoint(pointEastOf(LAT, LON, 400), 0, 8);
    const fix = makeFix({ lat: offset.lat, lon: offset.lon, bearing: 90 });
    const snap = snapFix(fix, null, 30, getShape);
    expect(snap.snapped).toBe(true);
    expect(snap.mode).toBe("shape");
    expect(snap.distanceM).toBeLessThanOrEqual(MAX_SNAP_DISTANCE_M);
    expect(snap.s!.valueOf()).toBeGreaterThan(390);
  });

  it("uses GPS when the fix is farther than 40 m, heading disagrees, or the shape is missing", () => {
    const getShape = lineGetter();
    const farOffset = destinationPoint(pointEastOf(LAT, LON, 400), 0, 60);
    const far = makeFix({ lat: farOffset.lat, lon: farOffset.lon, bearing: 90 });
    expect(snapFix(far, null, 30, getShape).reason).toBe("too-far");

    const wrongHeading = fixAt(400, 270);
    expect(snapFix(wrongHeading, null, 30, getShape).reason).toBe("heading-mismatch");

    const noShape = fixAt(400, 90, { shapeId: "nope" });
    expect(snapFix(noShape, null, 30, getShape).reason).toBe("no-shape");
    expect(snapFix(fixAt(400, 90, { shapeId: null }), null, 30, getShape).reason).toBe("no-shape");
  });

  it("allows null bearing and caps heading disagreement at 60 deg", () => {
    const getShape = lineGetter();
    expect(snapFix(fixAt(400, null), null, 30, getShape).snapped).toBe(true);
    expect(snapFix(fixAt(400, 90 + MAX_HEADING_DIFF_DEG - 1), null, 30, getShape).snapped).toBe(
      true
    );
    expect(snapFix(fixAt(400, 90 + MAX_HEADING_DIFF_DEG + 5), null, 30, getShape).snapped).toBe(
      false
    );
  });

  it("rejects projections outside the backward/forward window around the previous s", () => {
    const getShape = lineGetter();
    const previous = { mode: "shape" as const, shapeId: "shape-1", s: 800 };
    expect(snapFix(fixAt(500, 90), previous, 30, getShape).reason).toBe("outside-window");
    const wayAhead = 800 + forwardWindowM(1) + 100;
    expect(snapFix(fixAt(wayAhead, 90), previous, 1, getShape).reason).toBe("outside-window");
    expect(snapFix(fixAt(820, 90), previous, 30, getShape).snapped).toBe(true);
  });
});

function previousAt(meters: number): OutlierPrevious {
  const fix = fixAt(meters);
  return {
    fix,
    timeMs: T0_MS,
    mode: "shape",
    s: meters,
    shapeId: "shape-1",
  };
}

function projectionFor(meters: number) {
  const shape = prepareShape(makeLineGeometry(LAT, LON, 2000, 100))!;
  const pos = pointEastOf(LAT, LON, meters);
  return projectOntoShape(shape, pos);
}

describe("outliers", () => {
  it("accepts a plausible forward fix", () => {
    const next = fixAt(400);
    const verdict = classifyFix(previousAt(300), next, T0_MS + 30_000, projectionFor(400));
    expect(verdict.kind).toBe("ok");
    expect(verdict.fadeOver).toBe(false);
    expect(verdict.reset).toBe(false);
  });

  it("marks backward jumps as fade-over outliers", () => {
    const next = fixAt(100);
    const verdict = classifyFix(previousAt(400), next, T0_MS + 30_000, projectionFor(100));
    expect(verdict.kind).toBe("backward");
    expect(verdict.fadeOver).toBe(true);
    expect(verdict.reset).toBe(false);
  });

  it("marks implausible implied speeds as fade-over outliers", () => {
    const next = fixAt(1800); // 1500 m in 5 s = 300 m/s
    const verdict = classifyFix(previousAt(300), next, T0_MS + 5_000, projectionFor(1800));
    expect(verdict.kind).toBe("implausible-speed");
    expect(verdict.fadeOver).toBe(true);
  });

  it("resets on trip change and fades over only for large jumps", () => {
    const near = classifyFix(
      previousAt(300),
      fixAt(310, 90, { tripId: "trip-2" }),
      T0_MS + 30_000,
      projectionFor(310)
    );
    expect(near.kind).toBe("trip-change");
    expect(near.reset).toBe(true);
    expect(near.fadeOver).toBe(false);

    const farFix = fixAt(300, 90, { tripId: "trip-2", lat: 39.0, lon: -84.5 });
    const far = classifyFix(previousAt(300), farFix, T0_MS + 30_000, null);
    expect(far.kind).toBe("trip-change");
    expect(far.reset).toBe(true);
    expect(far.fadeOver).toBe(true);
  });

  it("ignores small backward noise below the tolerance", () => {
    const next = fixAt(395);
    const verdict = classifyFix(previousAt(400), next, T0_MS + 30_000, projectionFor(395));
    expect(verdict.kind).toBe("ok");
  });
});

describe("fixture shape sanity", () => {
  it("reports movement distance consistent with haversine", () => {
    const a = fixAt(0);
    const b = fixAt(100);
    expect(haversineMeters(a.lat, a.lon, b.lat, b.lon)).toBeCloseTo(100, -1);
    expect(shortestArcDegrees(90, 90)).toBe(0);
  });
});
