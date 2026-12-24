import type { StaticRefresher } from "./refresh";

export const DEFAULT_STATIC_REFRESH_MS = 6 * 60 * 60 * 1000;

export function resolveRefreshIntervalMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.GTFS_REFRESH_INTERVAL_MS);
  if (Number.isFinite(raw) && raw >= 60_000) return Math.floor(raw);
  return DEFAULT_STATIC_REFRESH_MS;
}

/** Runs refresher.check() on an interval (unref'd) and returns a stop function. */
export function startStaticRefreshLoop(
  refresher: StaticRefresher,
  intervalMs: number = resolveRefreshIntervalMs(),
): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await refresher.check();
    } catch (err) {
      console.warn(`[Static] Refresh check failed: ${(err as Error).message}`);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
