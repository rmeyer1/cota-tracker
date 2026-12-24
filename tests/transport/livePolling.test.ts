import { describe, expect, it } from "vitest";
import { startPollingLoop } from "../../client/src/transport/livePolling";
import { FakeClock } from "./helpers/fakeClock";

interface Call {
  url: string;
  init: RequestInit | undefined;
}

async function flush(times = 4) {
  for (let i = 0; i < times; i++) await Promise.resolve();
}

function jsonResponse(body: unknown, headers: Record<string, string> = {}, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

function createFetch(responses: Array<() => unknown>) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch");
    return next();
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

function silentLoop(
  clock: FakeClock,
  fetchImpl: typeof fetch,
  pollMs = 5_000
) {
  return startPollingLoop({
    url: "/api/vehicles",
    pollMs,
    clock,
    fetchImpl,
    onPayload: () => {},
    onFailure: () => {},
  });
}

describe("conditional polling fallback", () => {
  it("sends If-None-Match once an ETag is observed and treats 304 as healthy", async () => {
    const clock = new FakeClock(10_000);
    const payloads: unknown[] = [];
    const failures: number[] = [];
    const notModified: number[] = [];
    const { calls, fetchImpl } = createFetch([
      () => jsonResponse({ vehicles: [] }, { etag: '"v1"', date: "Thu, 01 Jan 1970 00:00:10 GMT" }),
      () => jsonResponse(null, { etag: '"v1"', date: "Thu, 01 Jan 1970 00:00:20 GMT" }, 304),
    ]);
    const loop = startPollingLoop({
      url: "/api/vehicles",
      pollMs: 1_000,
      clock,
      fetchImpl,
      onPayload: (payload) => payloads.push(payload),
      onNotModified: (meta) => notModified.push(meta.dateMs ?? 0),
      onFailure: () => failures.push(1),
    });
    await flush();
    expect(calls[0].init).toBeUndefined();
    expect(payloads).toHaveLength(1);

    clock.advance(1_000);
    await flush();
    expect(calls[1].init).toEqual({ headers: { "If-None-Match": '"v1"' } });
    expect(notModified).toEqual([20_000]);
    expect(failures).toHaveLength(0);
    loop.stop();
  });
});

describe("polling pause, resume and failure", () => {
  it("pauses while hidden and refetches immediately on resume", async () => {
    const clock = new FakeClock(0);
    const { calls, fetchImpl } = createFetch([
      () => jsonResponse({ vehicles: [] }, { etag: '"v1"' }),
      () => jsonResponse({ vehicles: [] }, { etag: '"v1"' }),
      () => jsonResponse({ vehicles: [] }, { etag: '"v2"' }),
    ]);
    const loop = silentLoop(clock, fetchImpl);
    await flush();
    loop.pause();
    clock.advance(30_000);
    await flush();
    expect(calls).toHaveLength(1);
    loop.resume();
    loop.refetch();
    await flush();
    expect(calls).toHaveLength(3);
    loop.stop();
  });

  it("reports failures on non-ok responses and thrown fetches, then retries on schedule", async () => {
    const clock = new FakeClock(0);
    let failures = 0;
    let attempts = 0;
    const fetchImpl = (async () => {
      attempts += 1;
      if (attempts === 1) return jsonResponse({}, {}, 500);
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const loop = startPollingLoop({
      url: "/api/vehicles",
      pollMs: 1_000,
      clock,
      fetchImpl,
      onPayload: () => {},
      onFailure: () => failures += 1,
    });
    await flush();
    expect(failures).toBe(1);
    clock.advance(1_000);
    await flush();
    expect(failures).toBe(2);
    expect(attempts).toBe(2);
    loop.stop();
  });
});
