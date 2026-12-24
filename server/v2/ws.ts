import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { onVehicleFeedUpdate } from "../feed-events";
import { attachUpgradeHandler } from "../ws-upgrade";
import { WS_SERVER_OPTIONS } from "../ws-options";

export const V2_WS_PATH = "/ws/v2/vehicles";
const HEARTBEAT_INTERVAL_MS = 30_000;

export type V2SnapshotProvider = () => VehiclesSnapshotV2 | null;

export interface V2SocketState {
  server: WebSocketServer;
  setSnapshotSource(provider: V2SnapshotProvider | null): void;
  broadcast(snapshot: VehiclesSnapshotV2): void;
  clientCount(): number;
  close(): void;
}

interface V2Frame {
  type: "snapshot";
  data: VehiclesSnapshotV2;
}

interface V2Heartbeat {
  type: "heartbeat";
  serverTime: number;
}

function sendJson(ws: WebSocket, message: V2Frame | V2Heartbeat): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function sendHeartbeat(ws: WebSocket): void {
  sendJson(ws, { type: "heartbeat", serverTime: Date.now() });
}

function broadcastSnapshot(wss: WebSocketServer, snapshot: VehiclesSnapshotV2): void {
  if (!wss.clients.size) return;
  const payload = JSON.stringify({ type: "snapshot", data: snapshot } satisfies V2Frame);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  });
}

/** Sends a snapshot on connect and broadcasts only when the feedTime advances. */
function createNewFeedBroadcaster(
  wss: WebSocketServer,
  currentSnapshot: () => VehiclesSnapshotV2 | null,
) {
  let lastSentFeedTime = -1;
  const isNewFeed = (snapshot: VehiclesSnapshotV2): boolean => {
    if (snapshot.feedTime <= lastSentFeedTime) return false;
    lastSentFeedTime = snapshot.feedTime;
    return true;
  };
  return {
    onFeedUpdate(): void {
      const snapshot = currentSnapshot();
      if (snapshot && isNewFeed(snapshot)) broadcastSnapshot(wss, snapshot);
    },
    sendOnConnect(ws: WebSocket): void {
      ws.on("error", (err) => console.error(`[WS/v2] Client error: ${err.message}`));
      const snapshot = currentSnapshot();
      if (!snapshot) {
        sendHeartbeat(ws);
        return;
      }
      isNewFeed(snapshot);
      sendJson(ws, { type: "snapshot", data: snapshot });
    },
  };
}

/**
 * Creates the v2 snapshot socket on its own path. Each frame is
 * `{ type: "snapshot", data: VehiclesSnapshotV2 }` or `{ type: "heartbeat", serverTime }`.
 */
export function createV2SocketServer(server: Server): V2SocketState {
  const wss = new WebSocketServer(WS_SERVER_OPTIONS);
  let provider: V2SnapshotProvider | null = null;
  const currentSnapshot = (): VehiclesSnapshotV2 | null => {
    try {
      return provider?.() ?? null;
    } catch {
      return null;
    }
  };
  const broadcaster = createNewFeedBroadcaster(wss, currentSnapshot);
  const detachFeed = onVehicleFeedUpdate(() => broadcaster.onFeedUpdate());
  wss.on("connection", (ws) => broadcaster.sendOnConnect(ws));
  wss.on("error", (err) => console.error("[WS/v2] Server error:", err.message));
  const detachUpgrade = attachUpgradeHandler(server, V2_WS_PATH, (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });
  const heartbeat = setInterval(() => {
    wss.clients.forEach((client) => sendHeartbeat(client));
  }, HEARTBEAT_INTERVAL_MS);
  heartbeat.unref?.();
  return {
    server: wss,
    setSnapshotSource(next) {
      provider = next;
    },
    broadcast(snapshot) {
      broadcastSnapshot(wss, snapshot);
    },
    clientCount: () => wss.clients.size,
    close() {
      clearInterval(heartbeat);
      detachUpgrade();
      detachFeed();
      wss.clients.forEach((client) => client.terminate());
      wss.close();
      provider = null;
    },
  };
}

// Module-level singleton wired by server/index.ts so feed revisions broadcast
// to connected v2 clients on each new upstream feedTime (same dedupe as v1).
let activeV2Socket: V2SocketState | null = null;

export function initV2WebSocket(server: Server, provider: V2SnapshotProvider): V2SocketState {
  if (activeV2Socket) return activeV2Socket;
  const state = createV2SocketServer(server);
  state.setSnapshotSource(provider);
  activeV2Socket = state;
  state.server.on("close", () => {
    activeV2Socket = null;
  });
  return state;
}

export function getV2ClientCount(): number {
  return activeV2Socket?.clientCount() ?? 0;
}

export function isV2WebSocketAvailable(): boolean {
  return activeV2Socket !== null;
}

export function closeV2WebSocket(): void {
  activeV2Socket?.close();
  activeV2Socket = null;
}
