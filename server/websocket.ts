/**
 * WebSocket server for legacy real-time vehicle updates.
 *
 * Clients connect to /ws/vehicles and receive the current cached snapshot
 * immediately on connect, then an update whenever the upstream feed revision
 * changes (timestamp carries the upstream feed time).
 */

import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { attachUpgradeHandler } from "./ws-upgrade";
import { WS_SERVER_OPTIONS } from "./ws-options";

export interface VehicleUpdate {
  type: "vehicle_update";
  timestamp: number;
  vehicles: unknown[];
  vehicleCount: number;
}

export interface HeartbeatMessage {
  type: "heartbeat";
  timestamp: number;
}

export type WSMessage = VehicleUpdate | HeartbeatMessage;

export interface VehicleSnapshot {
  vehicles: unknown[];
  /** Upstream feed time in ms (feedTime * 1000), not the local poll clock. */
  timestamp: number;
}

export type SnapshotProvider = () => VehicleSnapshot | null;

let wss: WebSocketServer | null = null;
let detachUpgrade: (() => void) | null = null;
let heartbeatInterval: ReturnType<typeof setInterval> | null = null;
let snapshotProvider: SnapshotProvider | null = null;
let lastBroadcast: VehicleSnapshot | null = null;

const HEARTBEAT_INTERVAL_MS = 30_000;
export const V1_WS_PATH = "/ws/vehicles";

/** Registers the source used to push the current snapshot on client connect. */
export function setVehicleSnapshotSource(provider: SnapshotProvider | null): void {
  snapshotProvider = provider;
}

function currentSnapshot(): VehicleSnapshot | null {
  try {
    const provided = snapshotProvider?.() ?? null;
    if (provided) return provided;
  } catch {
    // Fall back to the last broadcast snapshot below.
  }
  return lastBroadcast;
}

export function buildVehicleUpdate(
  vehicles: unknown[],
  timestamp: number,
): VehicleUpdate {
  return {
    type: "vehicle_update",
    timestamp,
    vehicles,
    vehicleCount: Array.isArray(vehicles) ? vehicles.length : 0,
  };
}

function handleConnection(ws: WebSocket): void {
  const clientId = Math.random().toString(36).slice(2, 9);
  console.log(`[WS] Client connected: ${clientId}, total: ${wss!.clients.size}`);

  ws.on("error", (err) => {
    console.error(`[WS] Client ${clientId} error:`, err.message);
  });

  ws.on("close", () => {
    console.log(`[WS] Client disconnected: ${clientId}, total: ${wss ? wss.clients.size : 0}`);
  });

  // Push the current snapshot immediately so a new client never waits a poll.
  const snapshot = currentSnapshot();
  if (snapshot) {
    send(ws, buildVehicleUpdate(snapshot.vehicles, snapshot.timestamp));
  } else {
    send(ws, { type: "heartbeat", timestamp: Date.now() });
  }
}

/**
 * Initialize the legacy WebSocket server attached to an HTTP server.
 * Safe to call multiple times — only initializes once.
 */
export function initWebSocket(server: Server): void {
  if (wss) {
    console.log("[WS] Already initialized");
    return;
  }

  wss = new WebSocketServer(WS_SERVER_OPTIONS);
  detachUpgrade = attachUpgradeHandler(server, V1_WS_PATH, (req, socket, head) => {
    wss?.handleUpgrade(req, socket, head, (ws) => wss?.emit("connection", ws, req));
  });
  wss.on("connection", handleConnection);
  wss.on("error", (err) => {
    console.error("[WS] Server error:", err.message);
  });

  // Start heartbeat to keep connections alive
  heartbeatInterval = setInterval(() => {
    if (!wss) return;
    const msg: HeartbeatMessage = { type: "heartbeat", timestamp: Date.now() };
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(msg));
      }
    });
  }, HEARTBEAT_INTERVAL_MS);

  console.log(`[WS] WebSocket server initialized on ${V1_WS_PATH}`);
}

/**
 * Broadcast a vehicle update to all connected clients.
 * Called by gtfs-realtime.ts only when the feed revision changed; timestamp
 * should be the upstream feed time in ms.
 */
export function broadcastVehicleUpdate(
  vehicles: unknown[],
  timestamp?: number
): void {
  const resolved = timestamp ?? currentSnapshot()?.timestamp ?? Date.now();
  lastBroadcast = { vehicles, timestamp: resolved };
  if (!wss) return;

  const payload = JSON.stringify(buildVehicleUpdate(vehicles, resolved));
  let sent = 0;

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
      sent++;
    }
  });

  if (sent > 0) {
    console.log(`[WS] Broadcast vehicle update to ${sent} client(s)`);
  }
}

/** Send a message to a specific WebSocket client. */
function send(ws: WebSocket, message: WSMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

/** Return the number of currently connected clients. */
export function getClientCount(): number {
  return wss ? wss.clients.size : 0;
}

/** Check if WebSocket server is running. */
export function isWebSocketAvailable(): boolean {
  return wss !== null;
}

/** Gracefully shut down the WebSocket server. */
export function closeWebSocket(): void {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  detachUpgrade?.();
  detachUpgrade = null;

  if (wss) {
    wss.clients.forEach((client) => client.terminate());
    wss.close(() => {
      console.log("[WS] Server closed");
    });
    wss = null;
  }
  snapshotProvider = null;
  lastBroadcast = null;
}
