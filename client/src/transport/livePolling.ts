import { systemClock, type PlaybackClock } from "./playbackClock";
import { parseHttpDate, readResponseHeader } from "./clockSkew";

export interface PollMeta {
  /** Parsed HTTP `Date` header in ms, used for clock-skew sampling. */
  dateMs: number | null;
}

export interface PollingOptions {
  url: string;
  pollMs: number;
  clock?: PlaybackClock;
  fetchImpl?: typeof fetch;
  initialEtag?: string | null;
  startPaused?: boolean;
  onPayload(payload: unknown, meta: PollMeta): void;
  onNotModified?(meta: PollMeta): void;
  onFailure(): void;
}

export interface PollingLoop {
  stop(): void;
  pause(): void;
  resume(): void;
  refetch(): void;
}

function conditionalInit(etag: string | null): RequestInit | undefined {
  return etag ? { headers: { "If-None-Match": etag } } : undefined;
}

function readMeta(response: Response): PollMeta {
  return { dateMs: parseHttpDate(readResponseHeader(response, "date")) };
}

/**
 * Conditional REST polling fallback: sends If-None-Match once an ETag is known,
 * treats 304 as a healthy response, and pauses/resumes with tab visibility.
 */
class ConditionalPoller implements PollingLoop {
  private readonly clock: PlaybackClock;
  private readonly fetchImpl: typeof fetch;
  private readonly pollMs: number;
  private etag: string | null;
  private stopped = false;
  private paused: boolean;
  private inFlight = false;
  private queued = false;
  private timer: unknown = null;

  constructor(private readonly options: PollingOptions) {
    this.clock = options.clock ?? systemClock;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.pollMs = options.pollMs;
    this.etag = options.initialEtag ?? null;
    this.paused = options.startPaused === true;
    if (!this.paused) void this.run();
  }

  stop(): void {
    this.stopped = true;
    this.queued = false;
    this.clearTimer();
  }

  pause(): void {
    this.paused = true;
    this.queued = false;
    this.clearTimer();
  }

  resume(): void {
    if (this.stopped) return;
    this.paused = false;
    void this.run();
  }

  refetch(): void {
    if (this.stopped || this.paused) return;
    if (this.inFlight) {
      this.queued = true;
      return;
    }
    void this.run();
  }

  private clearTimer(): void {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    if (this.stopped || this.paused || this.inFlight || this.timer !== null) return;
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      void this.run();
    }, this.pollMs);
  }

  private async execute(): Promise<void> {
    try {
      const init = conditionalInit(this.etag);
      const response = init
        ? await this.fetchImpl(this.options.url, init)
        : await this.fetchImpl(this.options.url);
      const responseEtag = readResponseHeader(response, "etag");
      if (responseEtag) this.etag = responseEtag;
      const meta = readMeta(response);
      if (response.status === 304) {
        this.options.onNotModified?.(meta);
        return;
      }
      if (!response.ok) {
        this.options.onFailure();
        return;
      }
      this.options.onPayload(await response.json(), meta);
    } catch {
      this.options.onFailure();
    }
  }

  private async run(): Promise<void> {
    if (this.stopped || this.paused) return;
    if (this.inFlight) {
      this.queued = true;
      return;
    }
    this.inFlight = true;
    this.queued = false;
    this.clearTimer();
    try {
      await this.execute();
    } finally {
      this.inFlight = false;
    }
    if (this.stopped || this.paused) {
      this.queued = false;
      return;
    }
    if (this.queued) {
      this.queued = false;
      void this.run();
      return;
    }
    this.schedule();
  }
}

export function startPollingLoop(options: PollingOptions): PollingLoop {
  return new ConditionalPoller(options);
}
