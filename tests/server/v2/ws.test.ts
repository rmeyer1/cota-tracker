import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { VehiclesSnapshotV2 } from "../../../shared/contract";
import { emitVehicleFeedUpdate } from "../../../server/feed-events";
import { attachUpgradeHandler } from "../../../server/ws-upgrade";
import { createV2SocketServer, V2_WS_PATH, type V2SocketState } from "../../../server/v2/ws";

const servers: Server[] = [];
const sockets: V2SocketState[] = [];

function listen(): Promise<{ server: Server; port: number }> {
  const server = createServer();
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({ server, port });
    });
  });
}

interface Client {
  socket: WebSocket;
  messages: any[];
}

async function connect(port: number, path = V2_WS_PATH): Promise<Client> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  const messages: any[] = [];
  socket.on("message", (data) => messages.push(JSON.parse(String(data))));
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve());
    socket.once("error", reject);
  });
  return { socket, messages };
}

async function nextMessage(client: Client, timeoutMs = 1000): Promise<any> {
  const started = Date.now();
  while (client.messages.length === 0) {
    if (Date.now() - started > timeoutMs) throw new Error("timed out waiting for ws message");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return client.messages.shift();
}

async function settle(client: Client, ms = 60): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
  expect(client.messages).toEqual([]);
}

function snapshot(feedTime: number, vehicleId: string): VehiclesSnapshotV2 {
  return {
    v: 2,
    feedTime,
    serverTime: feedTime * 1000 + 500,
    staticVersion: "2026-JAN",
    vehicles: [
      {
        id: vehicleId,
        routeId: "001",
        tripId: "T1",
        shapeId: "S1",
        directionId: 0,
        lat: 40.0,
        lon: -83.0,
        bearing: null,
        speed: null,
        timestamp: feedTime,
        stopId: null,
        stopSequence: null,
      },
    ],
  };
}

function attach(server: Server): V2SocketState {
  const state = createV2SocketServer(server);
  sockets.push(state);
  return state;
}

afterEach(async () => {
  for (const state of sockets.splice(0)) state.close();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
});

describe("v2 vehicle WebSocket snapshot-on-connect", () => {
  it("pushes the current snapshot frame immediately on connect", async () => {
    const { server, port } = await listen();
    const state = attach(server);
    state.setSnapshotSource(() => snapshot(1798105099, "v1"));

    const client = await connect(port);
    const message = await nextMessage(client);
    client.socket.close();

    expect(message).toEqual({ type: "snapshot", data: snapshot(1798105099, "v1") });
    expect(state.clientCount()).toBe(1);
  });

  it("falls back to a heartbeat when no snapshot exists yet", async () => {
    const { server, port } = await listen();
    const state = attach(server);
    state.setSnapshotSource(() => null);

    const client = await connect(port);
    const message = await nextMessage(client);
    client.socket.close();

    expect(message.type).toBe("heartbeat");
    expect(typeof message.serverTime).toBe("number");
  });

  it("leaves other upgrade paths to their own handlers", async () => {
    const { server, port } = await listen();
    const state = attach(server);
    state.setSnapshotSource(() => snapshot(1798105099, "v1"));
    const legacy = new WebSocketServer({ noServer: true });
    const detach = attachUpgradeHandler(server, "/ws/vehicles", (req, socket, head) => {
      legacy.handleUpgrade(req, socket, head, (ws) => legacy.emit("connection", ws, req));
    });
    legacy.on("connection", (ws) => ws.send("legacy"));

    const legacySocket = new WebSocket(`ws://127.0.0.1:${port}/ws/vehicles`);
    const legacyMessage = await new Promise<string>((resolve, reject) => {
      legacySocket.once("message", (data) => resolve(String(data)));
      legacySocket.once("error", reject);
    });
    expect(legacyMessage).toBe("legacy");
    legacySocket.close();

    const v2Client = await connect(port);
    expect((await nextMessage(v2Client)).type).toBe("snapshot");
    v2Client.socket.close();
    detach();
    legacy.close();
  });
});

describe("v2 vehicle WebSocket feed broadcasts", () => {
  it("broadcasts a snapshot only when feedTime advances", async () => {
    const { server, port } = await listen();
    const state = attach(server);
    let current = snapshot(1798105099, "v1");
    state.setSnapshotSource(() => current);

    const client = await connect(port);
    expect((await nextMessage(client)).data.feedTime).toBe(1798105099);

    emitVehicleFeedUpdate(1798105129000);
    await settle(client);

    current = snapshot(1798105129, "v1");
    emitVehicleFeedUpdate(1798105129000);
    expect((await nextMessage(client)).data.feedTime).toBe(1798105129);

    emitVehicleFeedUpdate(1798105159000);
    await settle(client);

    current = snapshot(1798105159, "v3");
    emitVehicleFeedUpdate(1798105159000);
    expect((await nextMessage(client)).data).toMatchObject({ feedTime: 1798105159 });
    client.socket.close();
  });
});

describe("v2 vehicle WebSocket lifecycle", () => {
  it("tolerates provider errors and stops broadcasting after close", async () => {
    const { server, port } = await listen();
    const state = attach(server);
    state.setSnapshotSource(() => {
      throw new Error("boom");
    });

    const client = await connect(port);
    expect((await nextMessage(client)).type).toBe("heartbeat");
    emitVehicleFeedUpdate(1798105159000);
    await settle(client);

    state.close();
    sockets.splice(sockets.indexOf(state), 1);
    emitVehicleFeedUpdate(1798105189000);
    await settle(client);
    client.socket.close();
  });
});
