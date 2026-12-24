import { describe, expect, it } from "vitest";
import { fixtureSnapshots } from "../../client/src/transport/fixtureSnapshots";
import { fixtureShapeBundle, fixtureTripMap } from "../../client/src/transport/fixtureStatic";
import {
  createMotionEngine,
  type MotionEngine,
} from "../../client/src/domain/motionEngine";
import { prepareShape, projectOntoShape } from "../../client/src/domain/shape";
import { DEFAULT_PLAYBACK_DELAY_MS } from "../../client/src/domain/playbackClock";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import {
  T0_MS,
  makeCornerGeometry,
  makeFix,
  makeLineGeometry,
  makeSnapshot,
  makeShapeBundle,
  metersBetween,
  pointEastOf,
} from "./helpers";

const FRAME_MS = 16;
const LINE_LAT = 40.0;
const LINE_LON = -83.0;
const LINE_LENGTH_M = 1200;
const PLAYBACK_OFFSET_MS = DEFAULT_PLAYBACK_DELAY_MS;

function movingLineEngine(): MotionEngine {
  const shapes = makeShapeBundle({ "shape-1": makeLineGeometry(LINE_LAT, LINE_LON, LINE_LENGTH_M) });
  return createMotionEngine({ shapes });
}

function lineSnapshotAt(
  seconds: number,
  metersFromStart: number,
  id = "bus-1",
  overrides: Record<string, unknown> = {}
): VehiclesSnapshotV2 {
  const pos = pointEastOf(LINE_LAT, LINE_LON, metersFromStart);
  return makeSnapshot(
    [
      makeFix({
        id,
        lat: pos.lat,
        lon: pos.lon,
        bearing: 90,
        timestamp: Math.floor(T0_MS / 1000) + seconds,
        ...overrides,
      }),
    ],
    T0_MS + seconds * 1000
  );
}

function sampleFor(engine: MotionEngine, nowMs: number, id = "bus-1") {
  return engine.sampleTracks(nowMs).find((sample) => sample.id === id) ?? null;
}

function distanceToSegment(
  point: { lat: number; lon: number },
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const lat0 = ((a.lat + b.lat) / 2) * (Math.PI / 180);
  const kx = 111_195 * Math.cos(lat0);
  const ky = 111_195;
  const px = (point.lon - a.lon) * kx;
  const py = (point.lat - a.lat) * ky;
  const bx = (b.lon - a.lon) * kx;
  const by = (b.lat - a.lat) * ky;
  const len2 = bx * bx + by * by;
  const t = Math.max(0, Math.min(1, len2 > 0 ? (px * bx + py * by) / len2 : 0));
  return Math.hypot(px - bx * t, py - by * t);
}

/** Samples engine wall time across playback [fromPlaybackMs, toPlaybackMs]. */
function samplePlaybackWindow(
  engine: MotionEngine,
  fromPlaybackMs: number,
  toPlaybackMs: number,
  stepMs = FRAME_MS
) {
  const samples: Array<ReturnType<typeof sampleFor>> = [];
  for (let p = fromPlaybackMs; p <= toPlaybackMs; p += stepMs) {
    samples.push(sampleFor(engine, p + PLAYBACK_OFFSET_MS));
  }
  return samples.filter((s): s is NonNullable<typeof s> => s !== null);
}

describe("FE-5 acceptance: continuous motion", () => {
  it("moves a bus on every 16 ms frame between 30 s fixes with zero frozen frames", () => {
    const engine = movingLineEngine();
    engine.updateTracks(lineSnapshotAt(0, 0));
    engine.updateTracks(lineSnapshotAt(30, 250));
    const frames = samplePlaybackWindow(engine, T0_MS, T0_MS + 30_000);
    expect(frames.length).toBeGreaterThan(100);
    let frozen = 0;
    for (let i = 1; i < frames.length; i++) {
      if (frames[i].lat === frames[i - 1].lat && frames[i].lon === frames[i - 1].lon) {
        frozen += 1;
      }
    }
    expect(frozen).toBe(0);
    // The sampled path ends on the second fix and is snapped along the shape.
    const last = frames[frames.length - 1];
    expect(last.mode).toBe("shape");
    const endPos = pointEastOf(LINE_LAT, LINE_LON, 250);
    expect(metersBetween(last, endPos)).toBeLessThan(5);
  });

  it("stays within 5 m of the shape polyline on corners when snapped", () => {
    const geometry = makeCornerGeometry(LINE_LAT, LINE_LON);
    const prepared = prepareShape(geometry);
    expect(prepared).not.toBeNull();
    const engine = createMotionEngine({ shapes: makeShapeBundle({ "shape-1": geometry }) });
    const corner = pointEastOf(LINE_LAT, LINE_LON, 400);
    const northEnd = { lat: corner.lat + 400 / 111_195, lon: corner.lon };
    const start = { lat: corner.lat, lon: corner.lon - 400 / (111_195 * Math.cos((LINE_LAT * Math.PI) / 180)) };
    engine.updateTracks(
      makeSnapshot([makeFix({ lat: start.lat, lon: start.lon, bearing: 90 })], T0_MS)
    );
    engine.updateTracks(
      makeSnapshot(
        [
          makeFix({
            lat: northEnd.lat,
            lon: northEnd.lon,
            bearing: 0,
            timestamp: Math.floor(T0_MS / 1000) + 30,
          }),
        ],
        T0_MS + 30_000
      )
    );
    const frames = samplePlaybackWindow(engine, T0_MS, T0_MS + 30_000);
    expect(frames.length).toBeGreaterThan(100);
    expect(frames.every((sample) => sample.mode === "shape")).toBe(true);
    let maxOffShape = 0;
    let maxOffChord = 0;
    for (const sample of frames) {
      maxOffShape = Math.max(maxOffShape, projectOntoShape(prepared!, sample).distanceM);
      maxOffChord = Math.max(maxOffChord, distanceToSegment(sample, start, northEnd));
    }
    // Projection distance to the shape polyline stays <= 5 m on every sampled frame.
    expect(maxOffShape).toBeLessThanOrEqual(5);
    // And the path does not cut the corner: it leaves the straight chord by > 50 m.
    expect(maxOffChord).toBeGreaterThan(50);
  });

  it("fades a backward or outlier fix over instead of gliding backwards", () => {
    const engine = movingLineEngine();
    engine.updateTracks(lineSnapshotAt(0, 300));
    engine.updateTracks(lineSnapshotAt(30, 420));
    engine.updateTracks(lineSnapshotAt(60, 10));
    const fadeStart = T0_MS + 60_000 - 1_200;
    const oldPos = sampleFor(engine, fadeStart + PLAYBACK_OFFSET_MS);
    expect(oldPos).not.toBeNull();
    const mid = sampleFor(engine, T0_MS + 59_400 + PLAYBACK_OFFSET_MS);
    const end = sampleFor(engine, T0_MS + 60_000 + PLAYBACK_OFFSET_MS);
    expect(mid).not.toBeNull();
    expect(end).not.toBeNull();
    // At the start of fade-over the point is still at the old location.
    const settled = pointEastOf(LINE_LAT, LINE_LON, 420);
    expect(metersBetween(oldPos!, settled)).toBeLessThan(20);
    // Mid crossfade dips alpha below 1 instead of reverse-gliding.
    expect(mid!.alpha).toBeLessThan(0.25);
    expect(mid!.alpha).toBeGreaterThanOrEqual(0);
    expect(end!.alpha).toBeCloseTo(1, 3);
    // New position is the outlier target only after the crossfade.
    const outlier = pointEastOf(LINE_LAT, LINE_LON, 10);
    expect(metersBetween(end!, outlier)).toBeLessThan(5);
  });

  it("keeps a stationary bus within 3 m of its anchor", () => {
    const engine = movingLineEngine();
    engine.updateTracks(lineSnapshotAt(0, 100));
    engine.updateTracks(lineSnapshotAt(30, 102));
    engine.updateTracks(lineSnapshotAt(60, 104));
    const frames = samplePlaybackWindow(engine, T0_MS, T0_MS + 60_000);
    expect(frames.length).toBeGreaterThan(100);
    let maxDrift = 0;
    for (const sample of frames) {
      maxDrift = Math.max(maxDrift, metersBetween(sample, frames[0]));
    }
    expect(maxDrift).toBeLessThanOrEqual(3.01);
  });

  it("resets a track cleanly on trip change with no cross-city slide", () => {
    const engine = movingLineEngine();
    engine.updateTracks(lineSnapshotAt(0, 100));
    engine.updateTracks(lineSnapshotAt(30, 250));
    engine.updateTracks(
      makeSnapshot(
        [
          makeFix({
            tripId: "trip-2",
            lat: 39.0,
            lon: -84.5,
            bearing: 90,
            timestamp: Math.floor(T0_MS / 1000) + 60,
          }),
        ],
        T0_MS + 60_000
      )
    );
    const frames = samplePlaybackWindow(engine, T0_MS + 55_000, T0_MS + 65_000, 50);
    expect(frames.length).toBeGreaterThan(0);
    const atNewTrip = sampleFor(engine, T0_MS + 62_000 + PLAYBACK_OFFSET_MS);
    expect(atNewTrip).not.toBeNull();
    expect(metersBetween(atNewTrip!, { lat: 39.0, lon: -84.5 })).toBeLessThan(5);
    // No intermediate cross-city coordinates.
    for (const sample of frames) {
      const crossing = sample.lat > 39.2 && sample.lat < 39.8;
      expect(crossing).toBe(false);
    }
  });

  it("falls back to continuous GPS interpolation when the shape is missing or unusable", () => {
    const engine = createMotionEngine({ shapes: makeShapeBundle({}) });
    engine.updateTracks(lineSnapshotAt(0, 0, "bus-1", { shapeId: "missing" }));
    engine.updateTracks(lineSnapshotAt(30, 300, "bus-1", { shapeId: "missing" }));
    const frames = samplePlaybackWindow(engine, T0_MS, T0_MS + 30_000);
    expect(frames.length).toBeGreaterThan(100);
    expect(frames.every((sample) => sample.mode === "gps")).toBe(true);
    let frozen = 0;
    for (let i = 1; i < frames.length; i++) {
      if (frames[i].lat === frames[i - 1].lat && frames[i].lon === frames[i - 1].lon) frozen += 1;
    }
    expect(frozen).toBe(0);
    const end = frames[frames.length - 1];
    expect(metersBetween(end, pointEastOf(LINE_LAT, LINE_LON, 300))).toBeLessThan(5);
  });

  it("disables gliding in reduced-motion mode (stepped fallback)", () => {
    const engine = movingLineEngine();
    engine.setReducedMotion(true);
    engine.updateTracks(lineSnapshotAt(0, 0));
    engine.updateTracks(lineSnapshotAt(30, 300));
    const frames = samplePlaybackWindow(engine, T0_MS, T0_MS + 30_000);
    const positions = new Set(frames.map((s) => `${s.lat.toFixed(6)},${s.lon.toFixed(6)}`));
    // Stepped: only discrete fix positions, no continuous glide.
    expect(positions.size).toBeLessThanOrEqual(2);
  });

  it("evidences snap rate and metrics on the real FE-2 fixture sequence", () => {
    const engine = createMotionEngine({ shapes: fixtureShapeBundle });
    for (const snapshot of fixtureSnapshots) engine.updateTracks(snapshot);
    const metrics = engine.debugMetrics();
    expect(metrics.fixesProcessed).toBeGreaterThan(500);
    expect(metrics.snaps).toBeGreaterThan(0);
    expect(metrics.snapRate).toBeGreaterThan(0.1);
    expect(metrics.snapRate).toBeLessThanOrEqual(1);
    expect(fixtureTripMap["1066932"]).toBeDefined();
  });
});
