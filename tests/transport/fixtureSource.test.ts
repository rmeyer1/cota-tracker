import { describe, expect, it } from "vitest";
import { createFixtureSource } from "../../client/src/transport/fixtureSource";
import { fixtureSnapshots } from "../../client/src/transport/fixtureSnapshots";
import { FakeClock } from "./helpers/fakeClock";

function collect(speed: number, loop = false) {
  const clock = new FakeClock();
  const source = createFixtureSource(fixtureSnapshots, { speed, loop, clock });
  const emitted: string[] = [];
  const unsubscribe = source.subscribe((snapshot) => emitted.push(String(snapshot.feedTime)));
  return { clock, source, emitted, unsubscribe };
}

function sourceReplay() {
  const clock = new FakeClock();
  const source = createFixtureSource(fixtureSnapshots, { speed: 1, clock });
  const emitted: string[] = [];
  source.subscribe((snapshot) => emitted.push(String(snapshot.feedTime)));
  return { clock, source, emitted };
}

describe("FixtureSource playback timing", () => {
  it("emits at least 20 snapshots in order at 1x timing", () => {
    const { clock, emitted, unsubscribe } = collect(1);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toBe(String(fixtureSnapshots[0].feedTime));
    clock.advance(10 * 60 * 1000);
    expect(emitted).toHaveLength(fixtureSnapshots.length);
    expect(emitted).toEqual(fixtureSnapshots.map((snapshot) => String(snapshot.feedTime)));
    unsubscribe();
  });

  it("slows or speeds up proportionally to the requested speed", () => {
    const atOne = collect(1);
    const atTen = collect(10);
    const expectedGapMs = fixtureSnapshots[1].serverTime - fixtureSnapshots[0].serverTime;
    atOne.clock.advance(expectedGapMs - 1);
    expect(atOne.emitted).toHaveLength(1);
    atOne.clock.advance(1);
    expect(atOne.emitted).toHaveLength(2);
    atTen.clock.advance(expectedGapMs / 10 - 1);
    expect(atTen.emitted).toHaveLength(1);
    atTen.clock.advance(1);
    expect(atTen.emitted).toHaveLength(2);
    atOne.unsubscribe();
    atTen.unsubscribe();
  });

  it("preserves duplicate snapshots for downstream dedupe tests", () => {
    const { clock, emitted, unsubscribe } = collect(1);
    clock.advance(10 * 60 * 1000);
    const duplicateIndex = fixtureSnapshots.findIndex(
      (snapshot, index) => index > 0 && snapshot.feedTime === fixtureSnapshots[index - 1].feedTime
    );
    expect(duplicateIndex).toBeGreaterThan(0);
    expect(emitted[duplicateIndex]).toBe(emitted[duplicateIndex - 1]);
    unsubscribe();
  });
});

describe("FixtureSource determinism and lifecycle", () => {
  it("is deterministic across identical runs", () => {
    const first = collect(25);
    const second = collect(25);
    const totalMs = fixtureSnapshots[fixtureSnapshots.length - 1].serverTime - fixtureSnapshots[0].serverTime;
    const stepMs = 1000;
    for (let elapsed = 0; elapsed <= totalMs / 25; elapsed += stepMs) {
      first.clock.advance(stepMs);
      second.clock.advance(stepMs);
    }
    expect(first.emitted).toEqual(second.emitted);
    expect(first.clock.pendingTimes()).toEqual(second.clock.pendingTimes());
    first.unsubscribe();
    second.unsubscribe();
  });

  it("stops scheduling once the sequence ends unless looping is enabled", () => {
    const finish = collect(1000);
    finish.clock.advance(10_000_000);
    expect(finish.emitted).toHaveLength(fixtureSnapshots.length);
    expect(finish.clock.pendingTimes()).toHaveLength(0);
    finish.unsubscribe();

    const looping = collect(1000, true);
    looping.clock.advance(10_000_000);
    expect(looping.emitted.length).toBeGreaterThan(fixtureSnapshots.length);
    looping.unsubscribe();
  });

  it("cleans up timers when the last subscriber leaves and restarts fresh", () => {
    const { clock, emitted, unsubscribe } = collect(1);
    clock.advance(31_000);
    expect(emitted.length).toBe(2);
    unsubscribe();
    expect(clock.pendingTimes()).toHaveLength(0);
    const replay = sourceReplay();
    replay.clock.advance(31_000);
    expect(replay.emitted[0]).toBe(emitted[0]);
  });
});
