import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import type { Socket } from "node:net";
import { WebSocket } from "ws";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { emitVehicleFeedUpdate } from "../../server/feed-events";
import {
  broadcastVehicleUpdate,
  closeWebSocket,
  initWebSocket,
  setVehicleSnapshotSource,
} from "../../server/websocket";
import { createV2SocketServer, V2_WS_PATH, type V2SocketState } from "../../server/v2/ws";

interface Client {
  socket: WebSocket;
  raw: string[];
  negotiated: string;
}

const servers: Server[] = [];
const v2States: V2SocketState[] = [];

function listen(): Promise<{ server: Server; port: number; conns: Socket[] }> {
  const server = createServer();
  const conns: Socket[] = [];
  server.on("connection", (socket: Socket) => conns.push(socket));
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addressed = server.address();
      const port = typeof addressed === "object" && addressed ? addressed.port : 0;
      resolve({ server, port, conns });
    });
  });
}

async function connect(port: number, path: string, deflate: boolean): Promise<Client> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`, { perMessageDeflate: deflate });
  const raw: string[] = [];
  let negotiated = "";
  socket.on("upgrade", (res) => {
    negotiated = String(res.headers["sec-websocket-extensions"] ?? "");
  });
  socket.on("message", (data) => raw.push(String(data)));
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve());
    socket.once("error", reject);
  });
  return { socket, raw, negotiated };
}

async function nextMessage(client: Client, timeoutMs = 1000): Promise<string> {
  const started = Date.now();
  while (client.raw.length === 0) {
    if (Date.now() - started > timeoutMs) throw new Error("timed out waiting for ws message");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return client.raw.shift()!;
}

function settle(ms = 60): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function bigSnapshot(feedTime: number): VehiclesSnapshotV2 {
  const vehicles = Array.from({ length: 140 }, (_, i) => ({
    id: `4000${i}`, routeId: String(1 + (i % 40)).padStart(3, "0"),
    tripId: `TRIP-${feedTime}-${i}`, shapeId: `SHAPE-${i % 25}-LONG-OUTBOUND`,
    directionId: (i % 2) as 0 | 1 | null,
    lat: 39.9 + i * 0.001, lon: -83.1 + i * 0.001,
    bearing: 45.5, speed: 8.25, timestamp: feedTime,
    stopId: `STOP-${i}`, stopSequence: i,
  }));
  const serverTime = feedTime * 1000 + 500;
  return { v: 2, feedTime, serverTime, staticVersion: "2026-SEP-07-BB_20260924", vehicles };
}

function attachV2(server: Server): V2SocketState {
  const state = createV2SocketServer(server);
  v2States.push(state);
  return state;
}

afterEach(async () => {
  for (const state of v2States.splice(0)) state.close();
  closeWebSocket();
  setVehicleSnapshotSource(null);
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((r) => s.close(() => r()))));
});

describe("v2 WebSocket permessage-deflate negotiation", () => {
  it("negotiates for offering clients and keeps non-offering clients uncompressed", async () => {
    const { server, port } = await listen();
    const state = attachV2(server);
    const snap = bigSnapshot(1798105099);
    state.setSnapshotSource(() => snap);

    const deflated = await connect(port, V2_WS_PATH, true);
    const plain = await connect(port, V2_WS_PATH, false);
    const deflatedFrame = await nextMessage(deflated);
    const plainFrame = await nextMessage(plain);

    expect(deflated.socket.extensions).toContain("permessage-deflate");
    expect(deflated.negotiated).toContain("server_no_context_takeover");
    expect(deflated.negotiated).toContain("client_no_context_takeover");
    expect(plain.socket.extensions).toBe("");
    expect(plain.negotiated).toBe("");
    expect(deflatedFrame).toBe(plainFrame);
    expect(deflatedFrame).toBe(JSON.stringify({ type: "snapshot", data: snap }));
    expect(Buffer.byteLength(deflatedFrame)).toBeGreaterThan(30_000);

    deflated.socket.close();
    plain.socket.close();
  });

});

describe("v2 WebSocket permessage-deflate payload fidelity", () => {
  it("delivers byte-identical broadcast JSON to both client kinds", async () => {
    const { server, port } = await listen();
    const state = attachV2(server);
    let snap = bigSnapshot(1798105099);
    state.setSnapshotSource(() => snap);

    const deflated = await connect(port, V2_WS_PATH, true);
    const plain = await connect(port, V2_WS_PATH, false);
    await nextMessage(deflated);
    await nextMessage(plain);

    snap = bigSnapshot(1798105129);
    emitVehicleFeedUpdate(1798105129000);
    const nextDeflated = await nextMessage(deflated);
    const nextPlain = await nextMessage(plain);
    expect(nextDeflated).toBe(nextPlain);
    expect(nextDeflated).toBe(JSON.stringify({ type: "snapshot", data: snap }));

    deflated.socket.close();
    plain.socket.close();
  });

  it("delivers byte-identical heartbeat JSON to a deflate client", async () => {
    const { server, port } = await listen();
    const state = attachV2(server);
    state.setSnapshotSource(() => null);

    const client = await connect(port, V2_WS_PATH, true);
    const frame = await nextMessage(client);
    const heartbeat = JSON.parse(frame);
    expect(client.socket.extensions).toContain("permessage-deflate");
    expect(heartbeat.type).toBe("heartbeat");
    expect(typeof heartbeat.serverTime).toBe("number");
    expect(frame).toBe(JSON.stringify(heartbeat));
    client.socket.close();
  });
});

describe("v2 WebSocket permessage-deflate wire size", () => {
  it("sends measurably fewer wire bytes to a deflate client", async () => {
    const { server, port, conns } = await listen();
    const state = attachV2(server);
    let snap = bigSnapshot(1798105099);
    state.setSnapshotSource(() => snap);

    const plain = await connect(port, V2_WS_PATH, false);
    const deflated = await connect(port, V2_WS_PATH, true);
    await nextMessage(plain);
    await nextMessage(deflated);
    await settle(20);

    const [plainConn, deflatedConn] = conns;
    const plainBase = plainConn.bytesWritten;
    const deflatedBase = deflatedConn.bytesWritten;

    snap = bigSnapshot(1798105129);
    emitVehicleFeedUpdate(1798105129000);
    const plainFrame = await nextMessage(plain);
    const deflatedFrame = await nextMessage(deflated);
    await settle(20);

    const plainBytes = plainConn.bytesWritten - plainBase;
    const deflatedBytes = deflatedConn.bytesWritten - deflatedBase;
    expect(deflatedFrame).toBe(plainFrame);
    expect(plainBytes).toBeGreaterThan(Buffer.byteLength(plainFrame));
    expect(deflatedBytes).toBeLessThan(plainBytes / 2);

    plain.socket.close();
    deflated.socket.close();
  });
});

describe("v1 WebSocket permessage-deflate negotiation", () => {
  it("negotiates when offered, stays uncompressed otherwise, and preserves payloads", async () => {
    const { server, port } = await listen();
    initWebSocket(server);
    setVehicleSnapshotSource(() => ({
      vehicles: [{ vehicleId: "11413", routeId: "001", lat: 40.0, lon: -83.0 }],
      timestamp: 1798086409000,
    }));

    const deflated = await connect(port, "/ws/vehicles", true);
    const plain = await connect(port, "/ws/vehicles", false);
    const deflatedFrame = await nextMessage(deflated);
    const plainFrame = await nextMessage(plain);

    expect(deflated.socket.extensions).toContain("permessage-deflate");
    expect(plain.socket.extensions).toBe("");
    expect(deflatedFrame).toBe(plainFrame);
    expect(JSON.parse(deflatedFrame)).toMatchObject({
      type: "vehicle_update",
      timestamp: 1798086409000,
      vehicleCount: 1,
    });

    broadcastVehicleUpdate([{ vehicleId: "11414" }], 1798086439000);
    expect(await nextMessage(deflated)).toBe(await nextMessage(plain));

    deflated.socket.close();
    plain.socket.close();
  });
});
