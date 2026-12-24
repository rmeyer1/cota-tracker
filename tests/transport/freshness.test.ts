import { describe, expect, it } from "vitest";
import {
  computeFreshnessState,
  createFreshnessController,
  DEFAULT_STALE_AFTER_MS,
  feedAgeMs,
  nextStaleDelayMs,
  normalizeStaleAfterMs,
  type FreshnessState,
} from "../../client/src/transport/freshness";
import { FakeClock } from "./helpers/fakeClock";

describe("freshness helpers", () => {
  it("derives age from feed time and honors the configurable threshold", () => {
    expect(feedAgeMs(1000, 5000)).toBe(4000);
    expect(feedAgeMs(null, 5000)).toBeNull();
    expect(computeFreshnessState({
      wsConnected: true,
      pollingConnected: false,
      feedTimeMs: 1000,
      nowMs: 91_001,
    })).toBe("stale");
    expect(computeFreshnessState({
      wsConnected: true,
      pollingConnected: false,
      feedTimeMs: 1000,
      nowMs: 91_001,
      staleAfterMs: 120_000,
    })).toBe("live");
    expect(normalizeStaleAfterMs(undefined)).toBe(DEFAULT_STALE_AFTER_MS);
    expect(normalizeStaleAfterMs(-5)).toBe(DEFAULT_STALE_AFTER_MS);
  });

  it("is offline only when both WS and polling fail", () => {
    expect(computeFreshnessState({
      wsConnected: false,
      pollingConnected: false,
      feedTimeMs: Date.now(),
      nowMs: Date.now(),
    })).toBe("offline");
    expect(computeFreshnessState({
      wsConnected: false,
      pollingConnected: true,
      feedTimeMs: 1000,
      nowMs: 2000,
    })).toBe("live");
    expect(computeFreshnessState({
      wsConnected: true,
      pollingConnected: false,
      feedTimeMs: 1000,
      nowMs: 2000,
    })).toBe("live");
  });
});

describe("freshness controller timers", () => {
  it("schedules a transition when the stale threshold is crossed", () => {
    const clock = new FakeClock(100_000);
    const seen: FreshnessState[] = [];
    const controller = createFreshnessController({
      staleAfterMs: 90_000,
      clock,
      onChange: (state) => seen.push(state),
    });
    controller.updateConnection(true, false);
    controller.updateFeed(20_000, 0);
    expect(controller.current()).toBe("live");
    expect(nextStaleDelayMs({
      wsConnected: true,
      pollingConnected: false,
      feedTimeMs: 20_000,
      nowMs: 100_000,
    })).toBe(10_001);
    clock.advance(10_000);
    expect(controller.current()).toBe("live");
    clock.advance(1);
    expect(controller.current()).toBe("stale");
    expect(seen[seen.length - 1]).toBe("stale");
    controller.dispose();
    expect(clock.pendingTimes()).toHaveLength(0);
  });
});
