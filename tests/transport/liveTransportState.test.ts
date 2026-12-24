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

describe("live transport offline state", () => {
  it("goes offline only when both WS and polling fail", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(1_000_000);
    const freshness: FreshnessState[] = [];
    const failing = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const source = createLiveSource({
      clock,
      visibility: new FakeVisibility(),
      wsUrl: "wss://example.test/ws/vehicles",
      fetchImpl: failing,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsubSnap = source.subscribe(() => {});
    const unsubFresh = source.subscribeFreshness?.((s) => freshness.push(s));
    await flush(5);
    FakeWebSocket.instances[0].onclose?.();
    expect(freshness[freshness.length - 1]).toBe("offline");

    clock.advance(3_000);
    const reopened = FakeWebSocket.instances[1];
    reopened.onopen?.();
    expect(freshness[freshness.length - 1]).toBe("live");
    unsubFresh?.();
    unsubSnap();
    expect(reopened.closed).toBe(true);
  });
});

describe("live transport freshness", () => {
  it("derives freshness from feed time and turns stale past the threshold", async () => {
    const clock = new FakeClock(990_000);
    const freshness: FreshnessState[] = [];
    const snaps: VehiclesSnapshotV2[] = [];
    const payload = v1Payload(980_000);
    const source = createLiveSource({
      clock,
      staleAfterMs: 90_000,
      visibility: new FakeVisibility(),
      fetchImpl: (async () =>
        response(payload, { date: "Thu, 01 Jan 1970 00:16:30 GMT" })) as unknown as typeof fetch,
      WebSocketImpl: null,
    });
    const unsub = source.subscribe((s) => snaps.push(s));
    const unsubFresh = source.subscribeFreshness?.((s) => freshness.push(s));
    await flush(5);
    expect(snaps).toHaveLength(1);
    expect(freshness[freshness.length - 1]).toBe("live");

    clock.advance(90_000 - 10_000);
    expect(freshness[freshness.length - 1]).toBe("live");
    clock.advance(1);
    expect(freshness[freshness.length - 1]).toBe("stale");
    unsubFresh?.();
    unsub();
  });
});

describe("live transport visibility", () => {
  it("pauses polling while hidden and refetches on becoming visible", async () => {
    const clock = new FakeClock(0);
    const visibility = new FakeVisibility();
    let fetches = 0;
    const source = createLiveSource({
      clock,
      visibility,
      pollMs: 5_000,
      fetchImpl: (async () => {
        fetches += 1;
        return response(v1Payload(0), { etag: '"e1"' });
      }) as unknown as typeof fetch,
      WebSocketImpl: null,
    });
    visibility.hidden = true;
    const unsub = source.subscribe(() => {});
    await flush();
    expect(fetches).toBe(0);

    visibility.setHidden(false);
    await flush();
    expect(fetches).toBe(1);

    visibility.setHidden(true);
    clock.advance(20_000);
    await flush();
    expect(fetches).toBe(1);

    visibility.setHidden(false);
    await flush();
    expect(fetches).toBe(2);
    unsub();
  });
});
