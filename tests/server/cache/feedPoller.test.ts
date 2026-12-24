import { describe, expect, it, vi } from "vitest";
import { createFeedCache } from "../../../server/cache/feedCache";
import {
  createFeedPoller,
  type DecodedFeed,
  type FeedPollerOptions,
} from "../../../server/cache/feedPoller";

const URL = "https://example.test/vehicles.pb";

interface FakeFeed {
  timestamp: number;
  labels: string[];
  etag: string | null;
}

function decodeFake(buffer: Buffer): DecodedFeed<string> {
  const parsed = JSON.parse(buffer.toString("utf8")) as FakeFeed;
  return {
    header: { timestamp: parsed.timestamp },
    items: parsed.labels,
  };
}

function responseFor(feed: FakeFeed, status = 200): Response {
  const headers: Record<string, string> = {};
  if (feed.etag) headers.etag = feed.etag;
  return new Response(JSON.stringify(feed), { status, headers });
}

function createPoller(
  fetchImpl: (
    url: string,
    init?: RequestInit,
  ) => Promise<Response>,
) {
  const onUpdate = vi.fn();
  const cache = createFeedCache<string>();
  const options: FeedPollerOptions<string> = {
    url: URL,
    cache,
    decode: decodeFake,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    onUpdate,
  };
  return { poller: createFeedPoller(options), onUpdate, cache };
}

describe("createFeedPoller", () => {
  it("emits on the first feed and skips a duplicate feedTime", async () => {
    const first: FakeFeed = { timestamp: 1798086409, labels: ["a"], etag: '"e1"' };
    const duplicate: FakeFeed = { timestamp: 1798086409, labels: ["a-dup"], etag: '"e1"' };
    const replies = [responseFor(first), responseFor(duplicate)];
    const { poller, onUpdate, cache } = createPoller(async () => replies.shift()!);

    expect(await poller.poll()).toEqual({
      status: "updated",
      feedTime: 1798086409,
      items: ["a"],
    });
    expect(await poller.poll()).toEqual({ status: "unchanged", reason: "duplicate" });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(cache.current()?.items).toEqual(["a"]);
    expect(cache.current()?.feedTime).toBe(1798086409);
  });

  it("emits again when a newer feedTime arrives", async () => {
    const first: FakeFeed = { timestamp: 1798086409, labels: ["a"], etag: '"e1"' };
    const newer: FakeFeed = { timestamp: 1798086439, labels: ["b"], etag: '"e2"' };
    const replies = [responseFor(first), responseFor(newer)];
    const { poller, onUpdate } = createPoller(async () => replies.shift()!);

    await poller.poll();
    const second = await poller.poll();
    expect(second).toEqual({
      status: "updated",
      feedTime: 1798086439,
      items: ["b"],
    });
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

});

describe("createFeedPoller conditional requests", () => {
  it("sends If-None-Match and skips work on a 304 response", async () => {
    const calls: Array<{ headers: Record<string, string> }> = [];
    const first: FakeFeed = { timestamp: 1798086409, labels: ["a"], etag: '"e1"' };
    const replies = [responseFor(first), new Response(null, { status: 304, headers: { etag: '"e1"' } })];

    const { poller, onUpdate, cache } = createPoller(async (_url, init) => {
      calls.push({ headers: (init?.headers ?? {}) as Record<string, string> });
      return replies.shift()!;
    });

    await poller.poll();
    expect(await poller.poll()).toEqual({ status: "unchanged", reason: "not-modified" });
    expect(calls[0].headers).toEqual({});
    expect(calls[1].headers).toEqual({ "If-None-Match": '"e1"' });
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(cache.current()?.etag).toBe('"e1"');
  });

  it("reports a failed poll without invoking onUpdate", async () => {
    const failure = createPoller(async () => new Response(null, { status: 503 }));
    expect(await failure.poller.poll()).toEqual({ status: "failed", reason: "HTTP 503" });
    expect(failure.onUpdate).not.toHaveBeenCalled();

    const thrown = createPoller(async () => {
      throw new Error("offline");
    });
    expect(await thrown.poller.poll()).toEqual({ status: "failed", reason: "offline" });
    expect(thrown.onUpdate).not.toHaveBeenCalled();
  });

  it("propagates the upstream header timestamp as feedTime, not the poll clock", async () => {
    const first: FakeFeed = { timestamp: 1700000000, labels: ["old"], etag: null };
    const newer: FakeFeed = { timestamp: 1700000030, labels: ["new"], etag: null };
    const replies = [responseFor(first), responseFor(newer)];
    const { poller, onUpdate } = createPoller(async () => replies.shift()!);

    const before = Math.floor(Date.now() / 1000);
    await poller.poll();
    const second = await poller.poll();
    expect(second).toEqual({
      status: "updated",
      feedTime: 1700000030,
      items: ["new"],
    });
    expect(onUpdate.mock.calls[1][0].feedTime).toBe(1700000030);
    expect(onUpdate.mock.calls[1][0].feedTime).toBeLessThan(before);
  });
});

describe("poller cadence over repeated polls", () => {
  it("emits once per new feedTime across a 2-minute poll cadence", async () => {
    const updates: FakeFeed[] = [];
    for (let step = 0; step < 12; step++) {
      const feedTime = 1798086400 + Math.floor(step / 3) * 30;
      updates.push({ timestamp: feedTime, labels: [`poll-${step}`], etag: `"e${Math.floor(step / 3)}"` });
    }
    const replies = updates.map((feed) => responseFor(feed));
    const { poller, onUpdate } = createPoller(async () => replies.shift()!);
    const emitted: number[] = [];
    onUpdate.mockImplementation((update: { feedTime: number }) => emitted.push(update.feedTime));

    for (let poll = 0; poll < 12; poll++) await poller.poll();

    expect(onUpdate).toHaveBeenCalledTimes(4);
    expect(emitted).toEqual([1798086400, 1798086430, 1798086460, 1798086490]);
  });
});
