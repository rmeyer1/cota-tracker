import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATIC_REFRESH_MS, resolveRefreshIntervalMs, startStaticRefreshLoop } from "../../../server/static/loop";
import type { StaticRefresher } from "../../../server/static/refresh";

afterEach(() => {
  vi.useRealTimers();
});

describe("resolveRefreshIntervalMs", () => {
  it("defaults to six hours and accepts intervals of at least one minute", () => {
    expect(resolveRefreshIntervalMs({})).toBe(DEFAULT_STATIC_REFRESH_MS);
    expect(resolveRefreshIntervalMs({ GTFS_REFRESH_INTERVAL_MS: "60000" })).toBe(60000);
    expect(resolveRefreshIntervalMs({ GTFS_REFRESH_INTERVAL_MS: "10" })).toBe(DEFAULT_STATIC_REFRESH_MS);
    expect(resolveRefreshIntervalMs({ GTFS_REFRESH_INTERVAL_MS: "nope" })).toBe(DEFAULT_STATIC_REFRESH_MS);
  });
});

describe("startStaticRefreshLoop", () => {
  it("calls check on the interval and stops on the returned handle", async () => {
    vi.useFakeTimers();
    const check = vi.fn(async () => ({
      refreshed: false,
      reason: "unchanged" as const,
      staticVersion: "v1",
    }));
    const refresher: StaticRefresher = { seed: () => {}, check };
    const stop = startStaticRefreshLoop(refresher, 60_000);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(check).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(check).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it("does not overlap checks and keeps going after a rejected check", async () => {
    vi.useFakeTimers();
    let rejectFirst: ((err: Error) => void) | undefined;
    let calls = 0;
    const check = vi.fn(() => {
      calls++;
      if (calls === 1) {
        return new Promise<never>((_resolve, reject) => {
          rejectFirst = reject;
        });
      }
      return Promise.resolve({ refreshed: false, reason: "unchanged" as const, staticVersion: null });
    });
    const refresher: StaticRefresher = { seed: () => {}, check };
    const stop = startStaticRefreshLoop(refresher, 60_000);

    await vi.advanceTimersByTimeAsync(120_000);
    expect(check).toHaveBeenCalledTimes(1);
    rejectFirst?.(new Error("boom"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(check).toHaveBeenCalledTimes(2);
    stop();
  });
});
