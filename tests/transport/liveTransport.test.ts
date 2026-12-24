import { describe, expect, it } from "vitest";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { createLiveSource } from "../../client/src/transport/liveSource";
import { FakeClock } from "./helpers/fakeClock";
import {
  FakeVisibility,
  FakeWebSocket,
  flush,
  response,
  vehicle,
} from "./helpers/fakeLive";

function wsSource(clock: FakeClock, fetchImpl: typeof fetch) {
  return createLiveSource({
    clock,
    visibility: new FakeVisibility(),
    wsUrl: "wss://example.test/ws/vehicles",
    fetchImpl,
    WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
  });
}

describe("live transport reconnect", () => {
  it("reconnects with exponential backoff and resets on open", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(0);
    const source = wsSource(clock, (async () => response({}, {}, 500)) as unknown as typeof fetch);
    const unsubscribe = source.subscribe(() => {});
    FakeWebSocket.instances[0].onclose?.();
    clock.advance(2_999);
    expect(FakeWebSocket.instances).toHaveLength(1);
    clock.advance(1);
    expect(FakeWebSocket.instances).toHaveLength(2);

    FakeWebSocket.instances[1].onclose?.();
    clock.advance(5_999);
    expect(FakeWebSocket.instances).toHaveLength(2);
    clock.advance(1);
    expect(FakeWebSocket.instances).toHaveLength(3);

    FakeWebSocket.instances[2].onopen?.();
    FakeWebSocket.instances[2].onclose?.();
    clock.advance(3_000);
    expect(FakeWebSocket.instances).toHaveLength(4);
    unsubscribe();
  });
});

describe("live transport dedupe and validation", () => {
  it("dedupes repeated feed times across WS and ignores malformed frames", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(1798086422967);
    const source = wsSource(
      clock,
      (async () => response({ vehicles: "nope" })) as unknown as typeof fetch
    );
    const snapshots: VehiclesSnapshotV2[] = [];
    const states: boolean[] = [];
    const unsubscribe = source.subscribe((s) => snapshots.push(s));
    const unsubscribeConnection = source.subscribeConnection((c) => states.push(c));
    await flush();
    expect(states[states.length - 1]).toBe(false);

    const socket = FakeWebSocket.instances[0];
    socket.onopen?.();
    const frame = { type: "vehicle_update", timestamp: 1798086409000, vehicles: [vehicle] };
    socket.onmessage?.({ data: JSON.stringify(frame) });
    socket.onmessage?.({ data: JSON.stringify(frame) });
    socket.onmessage?.({ data: "not-json" });
    expect(snapshots).toHaveLength(1);
    expect(states[states.length - 1]).toBe(true);
    unsubscribe();
    unsubscribeConnection();
  });

  it("marks polling failed for schema-invalid responses", async () => {
    const clock = new FakeClock(10_000);
    const states: boolean[] = [];
    const source = createLiveSource({
      clock,
      visibility: new FakeVisibility(),
      WebSocketImpl: null,
      fetchImpl: (async () => response({ vehicles: "nope" })) as unknown as typeof fetch,
    });
    const unsubscribe = source.subscribe(() => {});
    const unsubConn = source.subscribeConnection((c) => states.push(c));
    await flush(5);
    expect(states[states.length - 1]).toBe(false);
    unsubscribe();
    unsubConn();
  });
});
