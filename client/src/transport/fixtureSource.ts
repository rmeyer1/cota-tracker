import type { VehiclesSnapshotV2 } from "@shared/contract";
import { normalizeSpeed } from "./sourceParams";
import { systemClock, type PlaybackClock } from "./playbackClock";
import type { SnapshotListener, VehicleSource } from "./types";

export interface FixtureSourceOptions {
  speed?: number;
  loop?: boolean;
  clock?: PlaybackClock;
}

const DEFAULT_LOOP_GAP_MS = 30_000;

function nextDelayMs(
  snapshots: VehiclesSnapshotV2[],
  index: number,
  loop: boolean
): number | null {
  if (index + 1 < snapshots.length) {
    return Math.max(0, snapshots[index + 1].serverTime - snapshots[index].serverTime);
  }
  if (!loop) return null;
  const last = snapshots[snapshots.length - 1];
  const previous = snapshots[snapshots.length - 2];
  const gap = previous ? Math.max(0, last.serverTime - previous.serverTime) : 0;
  return gap > 0 ? gap : DEFAULT_LOOP_GAP_MS;
}

class FixturePlayback {
  private readonly listeners = new Set<SnapshotListener>();
  private timer: unknown = null;
  private index = 0;

  constructor(
    private readonly snapshots: VehiclesSnapshotV2[],
    private readonly speed: number,
    private readonly loop: boolean,
    private readonly clock: PlaybackClock
  ) {}

  current(): VehiclesSnapshotV2 {
    return this.snapshots[this.index];
  }

  hasListeners(): boolean {
    return this.listeners.size > 0;
  }

  add(listener: SnapshotListener): void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.emit();
      this.schedule();
    } else {
      listener(this.current());
    }
  }

  remove(listener: SnapshotListener): void {
    this.listeners.delete(listener);
    if (this.listeners.size === 0) this.stop();
  }

  stop(): void {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
    this.index = 0;
  }

  private emit(): void {
    const snapshot = this.current();
    for (const listener of [...this.listeners]) listener(snapshot);
  }

  private schedule(): void {
    if (!this.hasListeners()) return;
    const delay = nextDelayMs(this.snapshots, this.index, this.loop);
    if (delay === null) return;
    const waitMs = delay / this.speed;
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      if (!this.hasListeners()) return;
      const next = this.index + 1;
      this.index = next >= this.snapshots.length ? 0 : next;
      this.emit();
      this.schedule();
    }, waitMs);
  }
}

export function createFixtureSource(
  snapshots: VehiclesSnapshotV2[],
  options: FixtureSourceOptions = {}
): VehicleSource {
  if (snapshots.length === 0) throw new Error("FixtureSource requires at least one snapshot");
  const playback = new FixturePlayback(
    snapshots,
    normalizeSpeed(options.speed ?? 1),
    options.loop ?? false,
    options.clock ?? systemClock
  );
  return {
    kind: "fixture",
    subscribe: (listener) => {
      playback.add(listener);
      return () => playback.remove(listener);
    },
    subscribeConnection: (listener) => {
      listener(true);
      return () => {};
    },
  };
}
