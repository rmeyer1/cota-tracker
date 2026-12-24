import { systemClock, type PlaybackClock } from "./playbackClock";

export type FreshnessState = "live" | "stale" | "offline";

export const DEFAULT_STALE_AFTER_MS = 90_000;

export interface FreshnessInput {
  wsConnected: boolean;
  pollingConnected: boolean;
  feedTimeMs: number | null;
  nowMs: number;
  staleAfterMs?: number;
}

export interface FreshnessOptions {
  staleAfterMs?: number;
  clock?: PlaybackClock;
  onChange?: (state: FreshnessState) => void;
}

export function normalizeStaleAfterMs(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_STALE_AFTER_MS;
  }
  return value;
}

/** Feed age is always measured from the upstream feed time, never receipt time. */
export function feedAgeMs(feedTimeMs: number | null, nowMs: number): number | null {
  if (feedTimeMs === null || feedTimeMs <= 0) return null;
  return Math.max(0, nowMs - feedTimeMs);
}

export function computeFreshnessState(input: FreshnessInput): FreshnessState {
  if (!input.wsConnected && !input.pollingConnected) return "offline";
  const age = feedAgeMs(input.feedTimeMs, input.nowMs);
  if (age !== null && age > normalizeStaleAfterMs(input.staleAfterMs)) return "stale";
  return "live";
}

/** Delay until a connected feed strictly exceeds the stale threshold, or null. */
export function nextStaleDelayMs(input: FreshnessInput): number | null {
  if (!input.wsConnected && !input.pollingConnected) return null;
  if (input.feedTimeMs === null || input.feedTimeMs <= 0) return null;
  if (computeFreshnessState(input) === "stale") return null;
  const remaining =
    input.feedTimeMs + normalizeStaleAfterMs(input.staleAfterMs) - input.nowMs;
  return Math.max(0, remaining) + 1;
}

export interface FreshnessController {
  updateConnection(wsConnected: boolean, pollingConnected: boolean): void;
  updateFeed(feedTimeMs: number | null, skewMs: number): void;
  updateSkew(skewMs: number): void;
  refresh(): void;
  current(): FreshnessState;
  dispose(): void;
}

interface ControllerState {
  wsConnected: boolean;
  pollingConnected: boolean;
  feedTimeMs: number | null;
  skewMs: number;
}

class FreshnessTracker implements FreshnessController {
  private readonly clock: PlaybackClock;
  private readonly staleAfterMs: number;
  private readonly onChange?: (state: FreshnessState) => void;
  private readonly state: ControllerState = {
    wsConnected: false,
    pollingConnected: false,
    feedTimeMs: null,
    skewMs: 0,
  };
  private currentState: FreshnessState = "offline";
  private timer: unknown = null;

  constructor(options: FreshnessOptions) {
    this.clock = options.clock ?? systemClock;
    this.staleAfterMs = normalizeStaleAfterMs(options.staleAfterMs);
    this.onChange = options.onChange;
  }

  updateConnection(wsConnected: boolean, pollingConnected: boolean): void {
    this.state.wsConnected = wsConnected;
    this.state.pollingConnected = pollingConnected;
    this.recompute();
  }

  updateFeed(feedTimeMs: number | null, skewMs: number): void {
    this.state.feedTimeMs = feedTimeMs;
    this.setSkew(skewMs);
    this.recompute();
  }

  updateSkew(skewMs: number): void {
    this.setSkew(skewMs);
    this.recompute();
  }

  refresh(): void {
    this.recompute();
  }

  current(): FreshnessState {
    return this.currentState;
  }

  dispose(): void {
    this.clearTimer();
  }

  private setSkew(skewMs: number): void {
    this.state.skewMs = Number.isFinite(skewMs) ? skewMs : 0;
  }

  private input(): FreshnessInput {
    return {
      wsConnected: this.state.wsConnected,
      pollingConnected: this.state.pollingConnected,
      feedTimeMs: this.state.feedTimeMs,
      nowMs: this.clock.now() + this.state.skewMs,
      staleAfterMs: this.staleAfterMs,
    };
  }

  private clearTimer(): void {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
  }

  private scheduleStale(): void {
    const delay = nextStaleDelayMs(this.input());
    if (delay === null) return;
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      this.recompute();
    }, delay);
  }

  private recompute(): void {
    this.clearTimer();
    const next = computeFreshnessState(this.input());
    if (next !== this.currentState) {
      this.currentState = next;
      this.onChange?.(next);
    }
    this.scheduleStale();
  }
}

export function createFreshnessController(
  options: FreshnessOptions = {}
): FreshnessController {
  return new FreshnessTracker(options);
}
