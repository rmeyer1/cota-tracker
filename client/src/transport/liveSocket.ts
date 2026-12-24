import { systemClock, type PlaybackClock } from "./playbackClock";

export interface SocketHandlers {
  onMessage(payload: unknown): void;
  onConnection(connected: boolean): void;
}

export interface SocketSession {
  close(): void;
}

const RECONNECT_MS = 3_000;

type WebSocketCtor = typeof WebSocket;

export function openVehicleSocket(
  WebSocketImpl: WebSocketCtor,
  url: string,
  handlers: SocketHandlers,
  clock: PlaybackClock = systemClock
): SocketSession {
  let socket: WebSocket | null = null;
  let reconnectTimer: unknown = null;
  let closed = false;

  const connect = () => {
    if (closed) return;
    try {
      const ws = new WebSocketImpl(url);
      socket = ws;
      ws.onmessage = (event) => {
        try {
          handlers.onMessage(JSON.parse(String(event.data)));
        } catch {
          // Ignore malformed frames; polling remains the fallback.
        }
      };
      ws.onopen = () => handlers.onConnection(true);
      ws.onerror = () => handlers.onConnection(false);
      ws.onclose = () => {
        socket = null;
        handlers.onConnection(false);
        if (!closed) reconnectTimer = clock.setTimeout(connect, RECONNECT_MS);
      };
    } catch {
      handlers.onConnection(false);
    }
  };

  connect();
  return {
    close() {
      closed = true;
      if (reconnectTimer !== null) clock.clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        socket.close();
        socket = null;
      }
    },
  };
}
