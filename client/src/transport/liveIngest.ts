import type { VehiclesSnapshotV2 } from "@shared/contract";
import { createClockSkewEstimator, type ClockSkewEstimator } from "./clockSkew";
import {
  createFreshnessController,
  type FreshnessController,
  type FreshnessState,
} from "./freshness";
import type { PlaybackClock } from "./playbackClock";
import { decodeRestPayload, decodeWsPayload, type DecodedPayload } from "./payloadValidation";
import { createDedupeFilter, type DedupeFilter } from "./snapshotDedupe";

const SKEW_SAMPLES = 5;

export interface IngestCallbacks {
  onSnapshot(snapshot: VehiclesSnapshotV2): void;
  onConnection(connected: boolean): void;
  onFreshness(state: FreshnessState): void;
}

export interface IngestOptions {
  clock: PlaybackClock;
  staleAfterMs?: number;
  callbacks: IngestCallbacks;
}

/**
 * Owns the transport's shared state: dedupe, clock-skew samples, freshness,
 * and the combined WS-or-polling connection flag.
 */
export class LiveIngest {
  private readonly dedupe: DedupeFilter = createDedupeFilter();
  private readonly skew: ClockSkewEstimator = createClockSkewEstimator(SKEW_SAMPLES);
  private readonly freshness: FreshnessController;
  private wsConnected = false;
  private pollingConnected = false;
  private combined = false;

  constructor(private readonly options: IngestOptions) {
    this.freshness = createFreshnessController({
      staleAfterMs: options.staleAfterMs,
      clock: options.clock,
      onChange: (state) => options.callbacks.onFreshness(state),
    });
  }

  currentFreshness(): FreshnessState {
    return this.freshness.current();
  }

  reset(): void {
    this.dedupe.reset();
    this.skew.reset();
    this.freshness.updateFeed(null, 0);
  }

  setSocketConnected(connected: boolean): void {
    this.wsConnected = connected;
    this.publishConnection();
  }

  setPollingConnected(connected: boolean): void {
    this.pollingConnected = connected;
    this.publishConnection();
  }

  acceptRest(payload: unknown, dateMs: number | null): boolean {
    const now = this.options.clock.now();
    const decoded = decodeRestPayload(payload, now);
    if (!decoded) {
      this.setPollingConnected(false);
      return false;
    }
    this.setPollingConnected(true);
    // A v2 payload carries an exact serverTime; fall back to the coarse HTTP Date header.
    this.sampleSkew(decoded.serverTimeMs ?? dateMs, now);
    this.consume(decoded);
    return true;
  }

  acceptWs(payload: unknown): void {
    const now = this.options.clock.now();
    const decoded = decodeWsPayload(payload, now);
    if (!decoded) return;
    this.setSocketConnected(true);
    this.sampleSkew(decoded.serverTimeMs, now);
    this.consume(decoded);
  }

  acceptNotModified(dateMs: number | null): void {
    this.sampleSkew(dateMs, this.options.clock.now());
    this.setPollingConnected(true);
    this.freshness.updateSkew(this.skew.medianSkewMs());
  }

  refreshFreshness(): void {
    this.freshness.refresh();
  }

  private sampleSkew(serverTimeMs: number | null, clientTimeMs: number): void {
    if (serverTimeMs !== null) this.skew.add(serverTimeMs, clientTimeMs);
  }

  private consume(decoded: DecodedPayload): void {
    const accepted = this.dedupe.accept(decoded.snapshot);
    const feedSeconds = decoded.snapshot.feedTime;
    this.freshness.updateFeed(
      feedSeconds > 0 ? feedSeconds * 1000 : null,
      this.skew.medianSkewMs()
    );
    if (accepted) this.options.callbacks.onSnapshot(accepted);
  }

  private publishConnection(): void {
    const next = this.wsConnected || this.pollingConnected;
    this.freshness.updateConnection(this.wsConnected, this.pollingConnected);
    if (next === this.combined) return;
    this.combined = next;
    this.options.callbacks.onConnection(next);
  }
}
