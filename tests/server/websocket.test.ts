import { afterEach, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { WebSocket } from "ws";
import {
  broadcastVehicleUpdate,
  closeWebSocket,
  initWebSocket,
  setVehicleSnapshotSource,
} from "../../server/websocket";

const servers: Server[] = [];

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
  messages: unknown[];
}

async function connect(port: number): Promise<Client> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws/vehicles`);
  const messages: unknown[] = [];
  socket.on("message", (data) => messages.push(JSON.parse(String(data))));
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve());
    socket.once("error", reject);
  });
  return { socket, messages };
}

async function nextMessage(client: Client, timeoutMs = 1000): Promise<unknown> {
  const started = Date.now();
  while (client.messages.length === 0) {
    if (Date.now() - started > timeoutMs) throw new Error("timed out waiting for ws message");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return client.messages.shift();
}

afterEach(async () => {
  closeWebSocket();
  setVehicleSnapshotSource(null);
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
});

describe("WebSocket snapshot-on-connect", () => {
  it("pushes the current snapshot immediately when a client connects", async () => {
    const { server, port } = await listen();
    initWebSocket(server);
    setVehicleSnapshotSource(() => ({
      vehicles: [{ vehicleId: "11413" }],
      timestamp: 1798086409000,
    }));

    const started = Date.now();
    const client = await connect(port);
    const message = await nextMessage(client);
    const elapsed = Date.now() - started;
    client.socket.close();

    expect(message).toEqual({
      type: "vehicle_update",
      timestamp: 1798086409000,
      vehicles: [{ vehicleId: "11413" }],
      vehicleCount: 1,
    });
    expect(elapsed).toBeLessThan(500);
  });

  it("falls back to a heartbeat when no snapshot is cached yet", async () => {
    const { server, port } = await listen();
    initWebSocket(server);
    setVehicleSnapshotSource(() => null);

    const client = await connect(port);
    const message = (await nextMessage(client)) as { type: string };
    client.socket.close();

    expect(message.type).toBe("heartbeat");
  });

  it("broadcasts the upstream feed timestamp to connected clients", async () => {
    const { server, port } = await listen();
    initWebSocket(server);
    setVehicleSnapshotSource(() => null);

    const client = await connect(port);
    await nextMessage(client);
    broadcastVehicleUpdate([{ vehicleId: "11414" }], 1798086439000);

    expect(await nextMessage(client)).toEqual({
      type: "vehicle_update",
      timestamp: 1798086439000,
      vehicles: [{ vehicleId: "11414" }],
      vehicleCount: 1,
    });
    client.socket.close();
  });
});
