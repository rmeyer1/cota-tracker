import { systemClock, type PlaybackClock } from "./playbackClock";

export interface SocketHandlers {
  onMessage(payload: unknown): void;
  onConnection(connected: boolean): void;
}

export interface SocketOptions {
  clock?: PlaybackClock;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffFactor?: number;
}

export interface SocketSession {
  close(): void;
}

export const DEFAULT_RECONNECT_DELAY_MS = 3_000;
export const DEFAULT_MAX_RECONNECT_DELAY_MS = 30_000;
const DEFAULT_BACKOFF_FACTOR = 2;

function isClock(value: SocketOptions | PlaybackClock): value is PlaybackClock {
  return typeof (value as PlaybackClock).now === "function";
}

function resolveClock(value: SocketOptions | PlaybackClock): {
  clock?: PlaybackClock;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffFactor?: number;
} {
  return isClock(value) ? { clock: value } : value;
}

type WebSocketCtor = typeof WebSocket;

interface BackoffConfig {
  initialMs: number;
  maxMs: number;
  factor: number;
}

function resolveBackoff(options: SocketOptions): BackoffConfig {
  return {
    initialMs: Math.max(0, options.initialDelayMs ?? DEFAULT_RECONNECT_DELAY_MS),
    maxMs: Math.max(0, options.maxDelayMs ?? DEFAULT_MAX_RECONNECT_DELAY_MS),
    factor: options.backoffFactor ?? DEFAULT_BACKOFF_FACTOR,
  };
}

class ReconnectingSocket implements SocketSession {
  private socket: WebSocket | null = null;
  private reconnectTimer: unknown = null;
  private attempt = 0;
  private closed = false;
  private readonly clock: PlaybackClock;
  private readonly backoff: BackoffConfig;

  constructor(
    private readonly WebSocketImpl: WebSocketCtor,
    private readonly url: string,
    private readonly handlers: SocketHandlers,
    options: SocketOptions
  ) {
    this.clock = options.clock ?? systemClock;
    this.backoff = resolveBackoff(options);
    this.connect();
  }

  close(): void {
    this.closed = true;
    this.clearReconnect();
    if (!this.socket) return;
    const ws = this.socket;
    this.socket = null;
    ws.onclose = null;
    ws.onerror = null;
    ws.onmessage = null;
    ws.close();
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) this.clock.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private nextDelay(): number {
    const delay = this.backoff.initialMs * Math.pow(this.backoff.factor, this.attempt);
    this.attempt += 1;
    return Math.min(this.backoff.maxMs, delay);
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer !== null) return;
    this.reconnectTimer = this.clock.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.nextDelay());
  }

  private wire(ws: WebSocket): void {
    ws.onmessage = (event) => {
      try {
        this.handlers.onMessage(JSON.parse(String(event.data)));
      } catch {
        // Ignore malformed frames; polling and the next frame remain available.
      }
    };
    ws.onopen = () => {
      this.attempt = 0;
      this.handlers.onConnection(true);
    };
    ws.onerror = () => {
      this.handlers.onConnection(false);
      try {
        ws.close();
      } catch {
        // Closing an already-failed socket is fine.
      }
      this.scheduleReconnect();
    };
    ws.onclose = () => {
      if (this.socket === ws) this.socket = null;
      this.handlers.onConnection(false);
      this.scheduleReconnect();
    };
  }

  private connect(): void {
    if (this.closed) return;
    try {
      const ws = new this.WebSocketImpl(this.url);
      this.socket = ws;
      this.wire(ws);
    } catch {
      this.handlers.onConnection(false);
      this.scheduleReconnect();
    }
  }
}

/**
 * Opens the vehicle WS with snapshot-on-connect handling and exponential
 * reconnect backoff. Backoff resets after a successful open.
 */
export function openVehicleSocket(
  WebSocketImpl: WebSocketCtor,
  url: string,
  handlers: SocketHandlers,
  options: SocketOptions | PlaybackClock = {}
): SocketSession {
  return new ReconnectingSocket(WebSocketImpl, url, handlers, resolveClock(options));
}
