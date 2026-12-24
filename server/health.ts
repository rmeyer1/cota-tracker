export interface RedisPingable {
  ping(): Promise<unknown>;
}

export interface RedisProbe {
  configured: boolean;
  client: RedisPingable | null;
}

export interface RedisHealth {
  ok: boolean;
  configured: boolean;
  latency?: number;
  error?: string;
}

const REDIS_PING_TIMEOUT_MS = 1000;

/** Pings Redis with a hard timeout so a stalled Redis cannot hang /api/status. */
export async function redisHealthCheck(
  probe: RedisProbe,
  timeoutMs: number = REDIS_PING_TIMEOUT_MS,
): Promise<RedisHealth> {
  if (!probe.configured) {
    return { ok: false, configured: false, error: "REDIS_URL not configured" };
  }
  if (!probe.client) {
    return { ok: false, configured: true, error: "Redis not connected" };
  }
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      probe.client.ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis ping timeout")), timeoutMs);
        timer.unref?.();
      }),
    ]);
    return { ok: true, configured: true, latency: Date.now() - started };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, configured: true, error: message };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
