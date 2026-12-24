import { describe, expect, it } from "vitest";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { createLiveSource } from "../../client/src/transport/liveSource";
import type { FreshnessState } from "../../client/src/transport/freshness";
import { FakeClock } from "./helpers/fakeClock";
import {
  FakeVisibility,
  FakeWebSocket,
  flush,
  response,
  v1Payload,
} from "./helpers/fakeLive";

interface Call {
  init: RequestInit | undefined;
}

describe("polling fallback when the socket is down", () => {
  it("keeps the source live via polling, sends If-None-Match and skips 304 repeats", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(10_000);
    const calls: Call[] = [];
    const payload = v1Payload(10_000);
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      calls.push({ init });
      if (calls.length === 1) {
        return response(payload, { etag: '"v1"', date: "Thu, 01 Jan 1970 00:00:10 GMT" });
      }
      return response(null, { etag: '"v1"', date: "Thu, 01 Jan 1970 00:00:30 GMT" }, 304);
    }) as unknown as typeof fetch;
    const source = createLiveSource({
      clock,
      pollMs: 20_000,
      visibility: new FakeVisibility(),
      wsUrl: "wss://example.test/ws/vehicles",
      fetchImpl,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const snapshots: VehiclesSnapshotV2[] = [];
    const states: boolean[] = [];
    const freshness: FreshnessState[] = [];
    const unsub = source.subscribe((s) => snapshots.push(s));
    const unsubConn = source.subscribeConnection((c) => states.push(c));
    const unsubFresh = source.subscribeFreshness?.((s) => freshness.push(s));

    await flush(5);
    FakeWebSocket.instances[0].onerror?.();
    FakeWebSocket.instances[0].onclose?.();
    expect(states[states.length - 1]).toBe(true);
    expect(snapshots).toHaveLength(1);
    expect(freshness[freshness.length - 1]).toBe("live");

    clock.advance(20_000);
    await flush(5);
    expect(calls[1].init).toEqual({ headers: { "If-None-Match": '"v1"' } });
    expect(snapshots).toHaveLength(1);
    expect(freshness[freshness.length - 1]).toBe("live");

    unsubFresh?.();
    unsubConn();
    unsub();
  });
});
