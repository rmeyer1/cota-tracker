import { describe, expect, it } from "vitest";
import {
  createFeedCache,
  isNewerFeed,
  readFeedTime,
  type FeedMarker,
} from "../../../server/cache/feedCache";

const marker = (feedTime: number, etag: string | null = null): FeedMarker => ({
  feedTime,
  etag,
});

describe("readFeedTime", () => {
  it("reads protobuf numeric, string and Long-like header timestamps", () => {
    expect(readFeedTime({ timestamp: 1798086409 })).toBe(1798086409);
    expect(readFeedTime({ timestamp: "1798086410" })).toBe(1798086410);
    expect(readFeedTime({ timestamp: { toNumber: () => 1798086411 } })).toBe(1798086411);
  });

  it("treats absent or invalid timestamps as 0", () => {
    expect(readFeedTime(null)).toBe(0);
    expect(readFeedTime({})).toBe(0);
    expect(readFeedTime({ timestamp: 0 })).toBe(0);
    expect(readFeedTime({ timestamp: -5 })).toBe(0);
    expect(readFeedTime({ timestamp: "nope" })).toBe(0);
    expect(readFeedTime({ timestamp: 10.9 })).toBe(10);
  });
});

describe("isNewerFeed", () => {
  it("accepts the first snapshot and rejects duplicate or older feed times", () => {
    expect(isNewerFeed(null, marker(100))).toBe(true);
    expect(isNewerFeed(marker(100), marker(100))).toBe(false);
    expect(isNewerFeed(marker(100), marker(90))).toBe(false);
    expect(isNewerFeed(marker(100), marker(130))).toBe(true);
  });

  it("falls back to ETag changes when upstream timestamps are missing", () => {
    expect(isNewerFeed(marker(0, '"a"'), marker(0, '"a"'))).toBe(false);
    expect(isNewerFeed(marker(0, '"a"'), marker(0, '"b"'))).toBe(true);
    expect(isNewerFeed(marker(0), marker(0, '"a"'))).toBe(true);
  });

  it("does not skip an initial snapshot with no timestamp or ETag", () => {
    expect(isNewerFeed(marker(0), marker(0))).toBe(true);
  });

  it("never regresses a known feedTime when a later response omits the header timestamp", () => {
    expect(isNewerFeed(marker(100, '"e1"'), marker(0, '"e2"'))).toBe(false);
  });
});

describe("createFeedCache", () => {
  it("skips duplicate feedTime snapshots without replacing the cached items", () => {
    const cache = createFeedCache<string>();
    const first = { items: ["a"], feedTime: 100, etag: '"e1"' };
    expect(cache.accept(first)).toBe(true);
    expect(cache.accept({ items: ["dup"], feedTime: 100, etag: '"e1"' })).toBe(false);
    expect(cache.current()).toEqual(first);
  });

  it("keeps the cached items but remembers a newer ETag on a duplicate feedTime", () => {
    const cache = createFeedCache<string>();
    cache.accept({ items: ["a"], feedTime: 100, etag: '"e1"' });
    expect(cache.accept({ items: ["dup"], feedTime: 100, etag: '"e2"' })).toBe(false);
    expect(cache.current()?.items).toEqual(["a"]);
    expect(cache.conditionalHeaders()).toEqual({ "If-None-Match": '"e2"' });
  });

  it("replaces the cached snapshot when feedTime advances", () => {
    const cache = createFeedCache<string>();
    cache.accept({ items: ["a"], feedTime: 100, etag: '"e1"' });
    const newer = { items: ["b"], feedTime: 130, etag: '"e2"' };
    expect(cache.accept(newer)).toBe(true);
    expect(cache.current()).toEqual(newer);
  });

  it("exposes If-None-Match only when an ETag was seen and tracks 304 ETags", () => {
    const cache = createFeedCache<string>();
    expect(cache.conditionalHeaders()).toEqual({});
    cache.accept({ items: ["a"], feedTime: 100, etag: '"e1"' });
    expect(cache.conditionalHeaders()).toEqual({ "If-None-Match": '"e1"' });
    cache.noteNotModified('"e1"');
    expect(cache.current()?.etag).toBe('"e1"');
    cache.noteNotModified('"e9"');
    expect(cache.current()?.etag).toBe('"e9"');
    expect(cache.conditionalHeaders()).toEqual({ "If-None-Match": '"e9"' });
  });
});
