import { describe, expect, it } from "vitest";
import {
  STALE_AFTER_SECONDS,
  computeFreshness,
  formatAge,
} from "../../client/src/domain/freshness";
import { adaptV1Response } from "../../client/src/transport/liveAdapter";

describe("freshness computation", () => {
  it("formats ages in seconds, minutes and hours", () => {
    expect(formatAge(0)).toBe("0s ago");
    expect(formatAge(59)).toBe("59s ago");
    expect(formatAge(60)).toBe("1m ago");
    expect(formatAge(125)).toBe("2m ago");
    expect(formatAge(7200)).toBe("2h ago");
  });

  it("returns null until a feed time is known", () => {
    expect(computeFreshness(undefined, 1_000_000)).toBeNull();
    expect(computeFreshness(0, 1_000_000)).toBeNull();
  });

  it("derives age from feed time rather than receipt time", () => {
    const feedTimeMs = 1_700_000_000_000;
    const receivedAt = feedTimeMs + 4_000;
    const freshness = computeFreshness(feedTimeMs, receivedAt + 3_000);
    expect(freshness?.ageSeconds).toBe(7);
    expect(freshness?.state).toBe("live");
    expect(freshness?.label).toBe("Live · updated 7s ago");
  });

  it("clamps future feed times to zero age", () => {
    const freshness = computeFreshness(2_000, 1_000);
    expect(freshness?.ageSeconds).toBe(0);
    expect(freshness?.label).toBe("Live · updated 0s ago");
  });

  it("marks feeds older than the stale threshold as stale", () => {
    const now = 10_000_000;
    const threshold = STALE_AFTER_SECONDS * 1000;
    expect(computeFreshness(now - threshold, now)?.state).toBe("live");
    const stale = computeFreshness(now - threshold - 1000, now);
    expect(stale?.state).toBe("stale");
    expect(stale?.label).toBe("Stale · updated 1m ago");
  });

  it("surfaces the transport offline state without losing the last feed age", () => {
    const now = 10_000_000;
    const feedTimeMs = now - 125_000;
    const offline = computeFreshness(feedTimeMs, now, "offline");
    expect(offline?.state).toBe("offline");
    expect(offline?.label).toBe("Offline · updated 2m ago");
    expect(computeFreshness(undefined, now, "offline")?.label).toBe("Offline");
  });

  it("trusts the transport freshness state when client and server clocks differ", () => {
    const now = 10_000_000;
    expect(computeFreshness(now - 125_000, now, "live")?.state).toBe("live");
    expect(computeFreshness(now - 5_000, now, "stale")?.state).toBe("stale");
  });

  it("consumes the true feedTime propagated by the live adapter", () => {
    const snapshot = adaptV1Response(
      { vehicles: [], lastUpdated: 1_798_086_409_000 },
      1_798_086_422_967
    );
    expect(snapshot.feedTime).toBe(1_798_086_409);
    const freshness = computeFreshness(snapshot.feedTime * 1000, 1_798_086_422_967);
    expect(freshness?.ageSeconds).toBe(13);
    expect(freshness?.label).toBe("Live · updated 13s ago");
  });
});
