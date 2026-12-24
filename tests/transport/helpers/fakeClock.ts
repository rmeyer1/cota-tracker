import type { PlaybackClock } from "../../../client/src/transport/playbackClock";

interface ScheduledTask {
  id: number;
  due: number;
  callback: () => void;
}

export class FakeClock implements PlaybackClock {
  private current: number;
  private nextId = 1;
  private tasks: ScheduledTask[] = [];

  constructor(start = 0) {
    this.current = start;
  }

  now(): number {
    return this.current;
  }

  setTimeout(callback: () => void, delayMs: number): number {
    const id = this.nextId++;
    this.tasks.push({ id, due: this.current + Math.max(0, delayMs), callback });
    return id;
  }

  clearTimeout(handle: unknown): void {
    this.tasks = this.tasks.filter((task) => task.id !== handle);
  }

  pendingTimes(): number[] {
    return this.tasks.map((task) => task.due).sort((a, b) => a - b);
  }

  advance(ms: number): void {
    const target = this.current + ms;
    for (;;) {
      this.tasks.sort((a, b) => a.due - b.due || a.id - b.id);
      const next = this.tasks[0];
      if (!next || next.due > target) break;
      this.tasks.shift();
      this.current = next.due;
      next.callback();
    }
    this.current = target;
  }
}
