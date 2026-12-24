export interface TimestampedEntry {
  timeMs: number;
}

export interface FixBuffer<T extends TimestampedEntry> {
  push(entry: T): boolean;
  latest(): T | null;
  previous(): T | null;
  first(): T | null;
  entries(): T[];
  size(): number;
  clear(): void;
}

export const DEFAULT_FIX_BUFFER_CAPACITY = 3;

/** Per-vehicle ring buffer of the newest timestamped fixes (oldest first). */
export function createFixBuffer<T extends TimestampedEntry>(
  capacity = DEFAULT_FIX_BUFFER_CAPACITY
): FixBuffer<T> {
  const limit = Math.max(2, Math.floor(capacity));
  let items: T[] = [];

  return {
    push(entry) {
      if (!Number.isFinite(entry.timeMs)) return false;
      const last = items[items.length - 1];
      if (last && entry.timeMs <= last.timeMs) return false;
      items.push(entry);
      if (items.length > limit) items.shift();
      return true;
    },
    latest: () => items[items.length - 1] ?? null,
    previous: () => (items.length >= 2 ? items[items.length - 2] : null),
    first: () => items[0] ?? null,
    entries: () => items.slice(),
    size: () => items.length,
    clear() {
      items = [];
    },
  };
}
