import { describe, expect, it } from "vitest";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { createLiveSource } from "../../client/src/transport/liveSource";
import { FakeClock } from "./helpers/fakeClock";

const v1Response = {
  vehicles: [
    {
      vehicleId: "11413",
      tripId: "1071486",
      routeId: "023",
      latitude: 40.06093978881836,
      longitude: -82.90907287597656,
      bearing: 95,
      speed: 4.5,
      timestamp: 1798086364,
      label: "1413",
      currentStopSequence: 454,
      stopId: "6405",
      currentStatus: "IN_TRANSIT_TO",
    },
  ],
  lastUpdated: 1798086409000,
  count: 1,
};

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;

  constructor(public readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  close() {
    this.closed = true;
  }
}

describe("LiveSource transport interface", () => {
  it("emits v2 snapshots from REST polling", async () => {
    const clock = new FakeClock(1798086422967);
    const source = createLiveSource({
      clock,
      fetchImpl: (async () => ({ ok: true, json: async () => v1Response })) as unknown as typeof fetch,
      WebSocketImpl: null,
    });
    const snapshots: VehiclesSnapshotV2[] = [];
    const unsubscribe = source.subscribe((snapshot) => snapshots.push(snapshot));
    await Promise.resolve();
    await Promise.resolve();
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].v).toBe(2);
    expect(snapshots[0].feedTime).toBe(1798086409);
    unsubscribe();
  });

  it("accepts ws updates and marks the connection state", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(1798086422967);
    const source = createLiveSource({
      clock,
      wsUrl: "wss://example.test/ws/vehicles",
      fetchImpl: (async () => ({ ok: false })) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const snapshots: VehiclesSnapshotV2[] = [];
    const states: boolean[] = [];
    const unsubscribe = source.subscribe((snapshot) => snapshots.push(snapshot));
    const unsubscribeConnection = source.subscribeConnection((connected) => states.push(connected));
    const socket = FakeWebSocket.instances[0];
    socket.onopen?.();
    socket.onmessage?.({
      data: JSON.stringify({
        type: "vehicle_update",
        timestamp: 1798086409000,
        vehicles: v1Response.vehicles,
      }),
    });
    expect(snapshots).toHaveLength(1);
    expect(states).toContain(true);
    socket.onclose?.();
    expect(states[states.length - 1]).toBe(false);
    clock.advance(3000);
    expect(FakeWebSocket.instances).toHaveLength(2);
    unsubscribe();
    unsubscribeConnection();
    expect(FakeWebSocket.instances[1].closed).toBe(true);
  });
});
