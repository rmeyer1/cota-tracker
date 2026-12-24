import { describe, expect, it } from "vitest";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { createLiveSource } from "../../client/src/transport/liveSource";
import { FakeClock } from "./helpers/fakeClock";
import {
  FakeVisibility,
  FakeWebSocket,
  flush,
  response,
  v1Payload,
} from "./helpers/fakeLive";

describe("initial snapshot latency", () => {
  it("fills vehicles from the initial REST fetch with no polling delay", async () => {
    const clock = new FakeClock(0);
    const snapshots: VehiclesSnapshotV2[] = [];
    const source = createLiveSource({
      clock,
      pollMs: 30_000,
      visibility: new FakeVisibility(),
      fetchImpl: (async () =>
        response(v1Payload(0), { etag: '"e1"' })) as unknown as typeof fetch,
      WebSocketImpl: null,
    });
    const unsub = source.subscribe((s) => snapshots.push(s));
    await flush(4);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].vehicles.length).toBe(1);
    unsub();
  });

  it("accepts the snapshot-on-connect WS frame immediately on open", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(0);
    const snapshots: VehiclesSnapshotV2[] = [];
    const source = createLiveSource({
      clock,
      visibility: new FakeVisibility(),
      wsUrl: "wss://example.test/ws/vehicles",
      fetchImpl: (async () => response({}, {}, 500)) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsub = source.subscribe((s) => snapshots.push(s));
    const socket = FakeWebSocket.instances[0];
    socket.onopen?.();
    const frame = { type: "vehicle_update", timestamp: 1798086409000, vehicles: v1Payload(0).vehicles };
    socket.onmessage?.({ data: JSON.stringify(frame) });
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].feedTime).toBe(1798086409);
    unsub();
  });
});
