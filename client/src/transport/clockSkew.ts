export interface ClockSkewEstimator {
  add(serverTimeMs: number, clientTimeMs: number): void;
  medianSkewMs(): number;
  sampleCount(): number;
  reset(): void;
}

function isUsableSample(serverTimeMs: number, clientTimeMs: number): boolean {
  return (
    Number.isFinite(serverTimeMs) &&
    Number.isFinite(clientTimeMs) &&
    serverTimeMs > 0 &&
    clientTimeMs > 0
  );
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Tracks the last `maxSamples` server-minus-client clock offsets. */
export function createClockSkewEstimator(maxSamples = 5): ClockSkewEstimator {
  const limit = Math.max(1, Math.floor(maxSamples));
  const samples: number[] = [];
  return {
    add(serverTimeMs, clientTimeMs) {
      if (!isUsableSample(serverTimeMs, clientTimeMs)) return;
      samples.push(serverTimeMs - clientTimeMs);
      while (samples.length > limit) samples.shift();
    },
    medianSkewMs() {
      return median(samples);
    },
    sampleCount() {
      return samples.length;
    },
    reset() {
      samples.length = 0;
    },
  };
}

export function parseHttpDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function readResponseHeader(response: unknown, name: string): string | null {
  try {
    const headers = (response as { headers?: { get?: (key: string) => string | null } })?.headers;
    return headers?.get?.(name) ?? null;
  } catch {
    return null;
  }
}
