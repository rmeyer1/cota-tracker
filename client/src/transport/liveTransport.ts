import type { VehiclesSnapshotV2 } from "@shared/contract";
import { LiveIngest } from "./liveIngest";
import { startPollingLoop, type PollingLoop, type PollMeta } from "./livePolling";
import { openVehicleSocket, type SocketOptions, type SocketSession } from "./liveSocket";
import { systemClock, type PlaybackClock } from "./playbackClock";
import type {
  ConnectionListener,
  FreshnessListener,
  SnapshotListener,
  VehicleSource,
} from "./types";
import type { FreshnessState } from "./freshness";
import { getDocumentVisibility, type VisibilityMonitor } from "./visibility";

export interface LiveTransportOptions {
  url?: string;
  pollMs?: number;
  wsUrl?: string;
  clock?: PlaybackClock;
  fetchImpl?: typeof fetch;
  WebSocketImpl?: typeof WebSocket | null;
  staleAfterMs?: number;
  initialEtag?: string | null;
  visibility?: VisibilityMonitor | null;
  reconnect?: SocketOptions;
}

const DEFAULT_POLL_MS = 15_000;

function defaultWsUrl(): string {
  if (typeof window === "undefined") return "";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/vehicles`;
}

function isHeartbeat(payload: unknown): boolean {
  return (
    typeof payload === "object" &&
    payload !== null &&
    (payload as { type?: unknown }).type === "heartbeat"
  );
}

class LiveTransport {
  private readonly snapshots = new Set<SnapshotListener>();
  private readonly connection = new Set<ConnectionListener>();
  private readonly fresh = new Set<FreshnessListener>();
  private readonly clock: PlaybackClock;
  private readonly ingest: LiveIngest;
  private polling: PollingLoop | null = null;
  private socket: SocketSession | null = null;
  private detachVisibility: (() => void) | null = null;
  private running = false;
  private connected = false;

  constructor(private readonly options: LiveTransportOptions) {
    this.clock = options.clock ?? systemClock;
    this.ingest = new LiveIngest({
      clock: this.clock,
      staleAfterMs: options.staleAfterMs,
      callbacks: {
        onSnapshot: (snapshot) => this.emitSnapshot(snapshot),
        onConnection: (connected) => this.emitConnection(connected),
        onFreshness: (state) => this.emitFreshness(state),
      },
    });
  }

  subscribeSnapshot(listener: SnapshotListener): () => void {
    this.snapshots.add(listener);
    if (!this.running) this.start();
    return () => {
      this.snapshots.delete(listener);
      if (this.snapshots.size === 0) this.stop();
    };
  }

  subscribeConnection(listener: ConnectionListener): () => void {
    this.connection.add(listener);
    listener(this.connected);
    return () => {
      this.connection.delete(listener);
    };
  }

  subscribeFreshness(listener: FreshnessListener): () => void {
    this.fresh.add(listener);
    listener(this.ingest.currentFreshness());
    return () => {
      this.fresh.delete(listener);
    };
  }

  private emitSnapshot(snapshot: VehiclesSnapshotV2): void {
    for (const listener of [...this.snapshots]) listener(snapshot);
  }

  private emitConnection(connected: boolean): void {
    this.connected = connected;
    for (const listener of [...this.connection]) listener(connected);
  }

  private emitFreshness(state: FreshnessState): void {
    for (const listener of [...this.fresh]) listener(state);
  }

  private handlePayload = (payload: unknown, meta: PollMeta): void => {
    this.ingest.acceptRest(payload, meta.dateMs);
  };

  private handleNotModified = (meta: PollMeta): void => {
    this.ingest.acceptNotModified(meta.dateMs);
  };

  private handlePollFailure = (): void => {
    this.ingest.setPollingConnected(false);
    this.ingest.refreshFreshness();
  };

  private handleFrame = (payload: unknown): void => {
    if (isHeartbeat(payload)) {
      this.ingest.setSocketConnected(true);
      return;
    }
    this.ingest.acceptWs(payload);
  };

  private handleVisibility = (hidden: boolean): void => {
    if (!this.polling) return;
    if (hidden) this.polling.pause();
    else this.polling.resume();
  };

  private start(): void {
    this.running = true;
    this.ingest.reset();
    const visibility =
      this.options.visibility === undefined
        ? getDocumentVisibility()
        : this.options.visibility;
    let startPaused = false;
    if (visibility) {
      startPaused = visibility.isHidden();
      this.detachVisibility = visibility.subscribe(this.handleVisibility);
    }
    this.polling = startPollingLoop({
      url: this.options.url ?? "/api/vehicles",
      pollMs: this.options.pollMs ?? DEFAULT_POLL_MS,
      clock: this.clock,
      fetchImpl: this.options.fetchImpl,
      initialEtag: this.options.initialEtag,
      startPaused,
      onPayload: this.handlePayload,
      onNotModified: this.handleNotModified,
      onFailure: this.handlePollFailure,
    });
    const WebSocketImpl =
      this.options.WebSocketImpl === undefined
        ? globalThis.WebSocket
        : this.options.WebSocketImpl;
    const wsUrl = this.options.wsUrl ?? defaultWsUrl();
    if (WebSocketImpl && wsUrl) {
      this.socket = openVehicleSocket(
        WebSocketImpl,
        wsUrl,
        { onMessage: this.handleFrame, onConnection: (c) => this.ingest.setSocketConnected(c) },
        { clock: this.clock, ...this.options.reconnect }
      );
    }
  }

  private stop(): void {
    this.running = false;
    this.polling?.stop();
    this.polling = null;
    this.socket?.close();
    this.socket = null;
    this.detachVisibility?.();
    this.detachVisibility = null;
    this.ingest.setSocketConnected(false);
    this.ingest.setPollingConnected(false);
    this.ingest.refreshFreshness();
  }
}

export function createLiveTransport(options: LiveTransportOptions): VehicleSource {
  const transport = new LiveTransport(options);
  return {
    kind: "live",
    subscribe: (listener) => transport.subscribeSnapshot(listener),
    subscribeConnection: (listener) => transport.subscribeConnection(listener),
    subscribeFreshness: (listener) => transport.subscribeFreshness(listener),
  };
}
