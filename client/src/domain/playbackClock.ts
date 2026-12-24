import { clamp } from "./geo";

export type PlaybackMode = "delayed" | "live";

export const DEFAULT_PLAYBACK_DELAY_MS = 32_000;
export const LIVE_PLAYBACK_DELAY_MS = 0;
export const MAX_PLAYBACK_DELAY_MS = 90_000;
const MAX_OFFSET_GAIN_PER_MS = 2;
const MAX_OFFSET_DECAY_PER_MS = 1;

export interface PlaybackClockOptions {
  mode?: PlaybackMode;
  delayMs?: number;
}

export interface PlaybackClock {
  readonly mode: PlaybackMode;
  readonly delayMs: number;
  sync(wallMs: number, newestFixMs: number): void;
  playbackTime(nowMs: number): number;
  isSynced(): boolean;
  setMode(mode: PlaybackMode): void;
  reset(): void;
}

interface ClockState {
  mode: PlaybackMode;
  delayMs: number;
  synced: boolean;
  offsetMs: number;
  targetOffsetMs: number;
  lastNowMs: number;
  lastPlaybackMs: number;
}

function resolveDelay(options: PlaybackClockOptions, mode: PlaybackMode): number {
  const explicit = options.delayMs;
  const fallback = mode === "live" ? LIVE_PLAYBACK_DELAY_MS : DEFAULT_PLAYBACK_DELAY_MS;
  const raw = explicit === undefined || !Number.isFinite(explicit) ? fallback : explicit;
  return clamp(raw, 0, MAX_PLAYBACK_DELAY_MS);
}

function createState(options: PlaybackClockOptions): ClockState {
  const mode: PlaybackMode = options.mode === "live" ? "live" : "delayed";
  return {
    mode,
    delayMs: resolveDelay(options, mode),
    synced: false,
    offsetMs: 0,
    targetOffsetMs: 0,
    lastNowMs: 0,
    lastPlaybackMs: 0,
  };
}

function syncState(state: ClockState, wallMs: number, newestFixMs: number): void {
  if (!Number.isFinite(wallMs) || !Number.isFinite(newestFixMs)) return;
  const target = newestFixMs - state.delayMs - wallMs;
  if (!state.synced) {
    state.synced = true;
    state.offsetMs = target;
    state.targetOffsetMs = target;
    state.lastNowMs = wallMs;
    state.lastPlaybackMs = wallMs + target;
    return;
  }
  state.targetOffsetMs = target;
}

function slewOffset(offsetMs: number, target: number, dt: number): number {
  const diff = target - offsetMs;
  return offsetMs + clamp(diff, -dt * MAX_OFFSET_DECAY_PER_MS, dt * MAX_OFFSET_GAIN_PER_MS);
}

function advanceState(state: ClockState, nowMs: number): number {
  if (!state.synced || !Number.isFinite(nowMs)) return state.lastPlaybackMs;
  if (nowMs <= state.lastNowMs) return state.lastPlaybackMs;
  const dt = nowMs - state.lastNowMs;
  state.offsetMs = slewOffset(state.offsetMs, state.targetOffsetMs, dt);
  state.lastPlaybackMs = Math.max(state.lastPlaybackMs, nowMs + state.offsetMs);
  state.lastNowMs = nowMs;
  return state.lastPlaybackMs;
}

function resetState(state: ClockState): void {
  state.synced = false;
  state.offsetMs = 0;
  state.targetOffsetMs = 0;
  state.lastNowMs = 0;
  state.lastPlaybackMs = 0;
}

/**
 * Maps wall-clock time onto the playback timeline. Delayed mode trails the
 * newest fix by ~32 s by default; live mode anchors to the newest fix on receipt.
 * Offset corrections are slew-limited so resyncs never jump or run backwards.
 */
export function createPlaybackClock(options: PlaybackClockOptions = {}): PlaybackClock {
  const state = createState(options);
  return {
    get mode() {
      return state.mode;
    },
    get delayMs() {
      return state.delayMs;
    },
    sync: (wallMs, newestFixMs) => syncState(state, wallMs, newestFixMs),
    playbackTime: (nowMs) => advanceState(state, nowMs),
    isSynced: () => state.synced,
    setMode(next) {
      const resolved: PlaybackMode = next === "live" ? "live" : "delayed";
      if (resolved === state.mode) return;
      state.mode = resolved;
      state.delayMs = resolveDelay(options, resolved);
      resetState(state);
    },
    reset: () => resetState(state),
  };
}
