import { systemClock, type PlaybackClock } from "./playbackClock";

export interface PollingOptions {
  url: string;
  pollMs: number;
  clock?: PlaybackClock;
  fetchImpl?: typeof fetch;
  onPayload(payload: unknown): void;
  onFailure(): void;
}

export interface PollingLoop {
  stop(): void;
}

export function startPollingLoop(options: PollingOptions): PollingLoop {
  const clock = options.clock ?? systemClock;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  let timer: unknown = null;
  let stopped = false;

  const tick = async () => {
    try {
      const response = await fetchImpl(options.url);
      if (response.ok) {
        options.onPayload(await response.json());
      } else {
        options.onFailure();
      }
    } catch {
      options.onFailure();
    }
    if (!stopped) timer = clock.setTimeout(tick, options.pollMs);
  };

  void tick();
  return {
    stop() {
      stopped = true;
      if (timer !== null) clock.clearTimeout(timer);
      timer = null;
    },
  };
}
