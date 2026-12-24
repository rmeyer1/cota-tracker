import type { VehiclesSnapshotV2 } from "@shared/contract";
import { adaptV1Response, adaptWsMessage } from "./liveAdapter";
import { startPollingLoop, type PollingLoop } from "./livePolling";
import { openVehicleSocket, type SocketSession } from "./liveSocket";
import { systemClock, type PlaybackClock } from "./playbackClock";
import type { ConnectionListener, SnapshotListener, VehicleSource } from "./types";

export interface LiveSourceOptions {
  url?: string;
  pollMs?: number;
  wsUrl?: string;
  clock?: PlaybackClock;
  fetchImpl?: typeof fetch;
  WebSocketImpl?: typeof WebSocket | null;
}

const DEFAULT_POLL_MS = 15_000;

function defaultWsUrl(): string {
  if (typeof window === "undefined") return "";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/vehicles`;
}

class LiveTransport {
  private readonly listeners = new Set<SnapshotListener>();
  private readonly connectionListeners = new Set<ConnectionListener>();
  private readonly clock: PlaybackClock;
  private polling: PollingLoop | null = null;
  private socket: SocketSession | null = null;
  private running = false;

  constructor(private readonly options: LiveSourceOptions) {
    this.clock = options.clock ?? systemClock;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    if (!this.running) this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  subscribeConnection(listener: ConnectionListener): () => void {
    this.connectionListeners.add(listener);
    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  private setConnected(connected: boolean): void {
    for (const listener of [...this.connectionListeners]) listener(connected);
  }

  private accept(snapshot: VehiclesSnapshotV2 | null): void {
    if (!snapshot) return;
    this.setConnected(true);
    for (const listener of [...this.listeners]) listener(snapshot);
  }

  private handlePayload = (payload: unknown): void => {
    try {
      this.accept(adaptV1Response(payload, this.clock.now()));
    } catch {
      this.setConnected(false);
    }
  };

  private handleFrame = (payload: unknown): void => {
    try {
      this.accept(adaptWsMessage(payload, this.clock.now()));
    } catch {
      // Ignore invalid frames; polling remains available.
    }
  };

  private start(): void {
    this.running = true;
    this.polling = startPollingLoop({
      url: this.options.url ?? "/api/vehicles",
      pollMs: this.options.pollMs ?? DEFAULT_POLL_MS,
      clock: this.clock,
      fetchImpl: this.options.fetchImpl,
      onPayload: this.handlePayload,
      onFailure: () => this.setConnected(false),
    });
    const WebSocketImpl = this.options.WebSocketImpl === undefined ? globalThis.WebSocket : this.options.WebSocketImpl;
    const wsUrl = this.options.wsUrl ?? defaultWsUrl();
    if (WebSocketImpl && wsUrl) {
      this.socket = openVehicleSocket(
        WebSocketImpl,
        wsUrl,
        { onMessage: this.handleFrame, onConnection: (c) => this.setConnected(c) },
        this.clock
      );
    }
  }

  private stop(): void {
    this.running = false;
    this.polling?.stop();
    this.polling = null;
    this.socket?.close();
    this.socket = null;
    this.setConnected(false);
  }
}

export function createLiveSource(options: LiveSourceOptions = {}): VehicleSource {
  const transport = new LiveTransport(options);
  return {
    kind: "live",
    subscribe: (listener) => transport.subscribe(listener),
    subscribeConnection: (listener) => transport.subscribeConnection(listener),
  };
}
