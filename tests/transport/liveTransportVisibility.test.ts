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
  vehicle,
} from "./helpers/fakeLive";

function v2Snapshot(feedTime: number): VehiclesSnapshotV2 {
  return {
    v: 2,
    feedTime,
    serverTime: feedTime * 1000 + 500,
    staticVersion: "2026-SEP-07",
    vehicles: [
      {
        id: vehicle.vehicleId,
        routeId: vehicle.routeId,
        tripId: vehicle.tripId,
        shapeId: "57601",
        directionId: 0,
        lat: vehicle.latitude,
        lon: vehicle.longitude,
        bearing: vehicle.bearing,
        speed: vehicle.speed,
        timestamp: feedTime,
        stopId: vehicle.stopId,
        stopSequence: vehicle.currentStopSequence,
        status: "IN_TRANSIT_TO",
      },
    ],
  };
}

function v2Frame(feedTime: number) {
  return JSON.stringify({ type: "snapshot", data: v2Snapshot(feedTime) });
}

describe("live transport socket visibility", () => {
  it("closes the WS while hidden and reconnects with a fresh snapshot when visible", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(1_000_000);
    const visibility = new FakeVisibility();
    const snapshots: VehiclesSnapshotV2[] = [];
    const freshness: FreshnessState[] = [];
    const source = createLiveSource({
      clock,
      pollMs: 30_000,
      visibility,
      wsUrl: "wss://example.test/ws/v2/vehicles",
      fetchImpl: (async () => response({}, {}, 500)) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsub = source.subscribe((s) => snapshots.push(s));
    const unsubFresh = source.subscribeFreshness?.((state) => freshness.push(state));
    await flush(5);
    expect(FakeWebSocket.instances).toHaveLength(1);
    const first = FakeWebSocket.instances[0];
    first.onopen?.();
    first.onmessage?.({ data: v2Frame(1_000) });
    expect(snapshots).toHaveLength(1);
    expect(freshness[freshness.length - 1]).toBe("live");

    visibility.setHidden(true);
    expect(first.closed).toBe(true);
    expect(first.onmessage).toBeNull();
    expect(freshness[freshness.length - 1]).toBe("offline");
    clock.advance(120_000);
    expect(FakeWebSocket.instances).toHaveLength(1);

    visibility.setHidden(false);
    expect(FakeWebSocket.instances).toHaveLength(2);
    const second = FakeWebSocket.instances[1];
    expect(second.closed).toBe(false);
    second.onopen?.();
    second.onmessage?.({ data: v2Frame(1_010) });
    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].feedTime).toBe(1_010);
    expect(freshness[freshness.length - 1]).toBe("live");

    unsubFresh?.();
    unsub();
    expect(second.closed).toBe(true);
  });

  it("resumes REST polling on visible and resyncs from the connect snapshot", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(1_000_000);
    const visibility = new FakeVisibility();
    const requested: string[] = [];
    const source = createLiveSource({
      clock,
      pollMs: 30_000,
      visibility,
      wsUrl: "wss://example.test/ws/v2/vehicles",
      fetchImpl: (async (url: string) => {
        requested.push(url);
        return response(v2Snapshot(1_010));
      }) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const snapshots: VehiclesSnapshotV2[] = [];
    const unsub = source.subscribe((s) => snapshots.push(s));
    await flush(5);
    const initialFetchCount = requested.length;
    visibility.setHidden(true);
    const hiddenFetchCount = requested.length;
    clock.advance(60_000);
    await flush(5);
    expect(requested.length).toBe(hiddenFetchCount);

    visibility.setHidden(false);
    await flush(5);
    expect(requested.length).toBe(initialFetchCount + 1);
    FakeWebSocket.instances[1].onopen?.();
    FakeWebSocket.instances[1].onmessage?.({ data: v2Frame(1_010) });
    expect(snapshots[snapshots.length - 1].feedTime).toBe(1_010);
    unsub();
  });

  it("keeps a single socket across rapid visibility toggles", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(0);
    const visibility = new FakeVisibility();
    const source = createLiveSource({
      clock,
      pollMs: 30_000,
      visibility,
      wsUrl: "wss://example.test/ws/v2/vehicles",
      fetchImpl: (async () => response({}, {}, 500)) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsub = source.subscribe(() => {});
    await flush(5);
    expect(FakeWebSocket.instances).toHaveLength(1);

    visibility.setHidden(false);
    expect(FakeWebSocket.instances).toHaveLength(1);

    for (let i = 0; i < 3; i += 1) {
      visibility.setHidden(true);
      visibility.setHidden(false);
    }
    expect(FakeWebSocket.instances).toHaveLength(4);
    const active = FakeWebSocket.instances[3];
    for (const socket of FakeWebSocket.instances.slice(0, 3)) {
      expect(socket.closed).toBe(true);
    }
    expect(active.closed).toBe(false);

    const closed = FakeWebSocket.instances[2];
    expect(closed.onclose).toBeNull();
    expect(closed.onerror).toBeNull();
    clock.advance(60_000);
    expect(FakeWebSocket.instances).toHaveLength(4);
    unsub();
    expect(active.closed).toBe(true);
  });

  it("does not open a socket while starting hidden and opens one on visible", async () => {
    FakeWebSocket.instances = [];
    const clock = new FakeClock(0);
    const visibility = new FakeVisibility();
    visibility.hidden = true;
    const source = createLiveSource({
      clock,
      pollMs: 30_000,
      visibility,
      wsUrl: "wss://example.test/ws/v2/vehicles",
      fetchImpl: (async () => response({}, {}, 500)) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsub = source.subscribe(() => {});
    await flush(5);
    expect(FakeWebSocket.instances).toHaveLength(0);
    visibility.setHidden(false);
    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.instances[0].url).toBe("wss://example.test/ws/v2/vehicles");
    unsub();
    expect(FakeWebSocket.instances[0].closed).toBe(true);
  });
});
