import Redis from "ioredis";

// Redis configuration
const REDIS_URL = process.env.REDIS_URL;
const REDIS_CHANNEL = "cota:vehicle:updates";

// Singleton instances
let redis: Redis | null = null;
let subscriber: Redis | null = null;
let publisher: Redis | null = null;

type UpdateHandler = (data: { timestamp?: number } & Record<string, unknown>) => void;
const updateHandlers: Set<UpdateHandler> = new Set();

function createClient(): Redis {
  return new Redis(REDIS_URL as string, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 200, 2000);
    },
    lazyConnect: true,
  });
}

/** Initialize Redis connection. */
export async function initRedis(): Promise<void> {
  if (!REDIS_URL) {
    console.log("[Redis] REDIS_URL not set, running without Redis cache");
    return;
  }

  try {
    redis = createClient();
    subscriber = createClient();
    publisher = createClient();

    await redis.connect();
    await subscriber.connect();
    await publisher.connect();

    await subscriber.subscribe(REDIS_CHANNEL);
    subscriber.on("message", (_channel, message) => {
      try {
        const data = JSON.parse(message);
        updateHandlers.forEach((handler) => handler(data));
      } catch (err) {
        console.error("[Redis] Error parsing pub/sub message:", err);
      }
    });
    console.log("[Redis] Connected and subscribed to", REDIS_CHANNEL);
  } catch (err) {
    console.warn("[Redis] Failed to connect to Redis, continuing without cache:", err);
    redis = null;
    subscriber = null;
    publisher = null;
  }
}

/** Check if Redis is available. */
export function isRedisAvailable(): boolean {
  return redis !== null && redis.status === "ready";
}

/** Internal active client for cache key operations. */
export function getRedisClient(): Redis | null {
  return isRedisAvailable() ? redis : null;
}

/** Internal publisher for pub/sub broadcasts. */
export function getRedisPublisher(): Redis | null {
  return isRedisAvailable() ? publisher : null;
}

export const REDIS_UPDATES_CHANNEL = REDIS_CHANNEL;

/** Subscribe to vehicle updates (for multi-instance synchronization). */
export function subscribeToVehicleUpdates(handler: UpdateHandler): () => void {
  updateHandlers.add(handler);
  return () => {
    updateHandlers.delete(handler);
  };
}

/** Health probe accessor: returns a client only once connected. */
export function getRedisProbe(): { configured: boolean; client: Redis | null } {
  if (!REDIS_URL) return { configured: false, client: null };
  return { configured: true, client: isRedisAvailable() ? redis : null };
}

/** Close Redis connections. */
export async function closeRedis(): Promise<void> {
  try {
    if (redis) await redis.quit();
    if (subscriber) await subscriber.quit();
    if (publisher) await publisher.quit();
    console.log("[Redis] Connections closed");
  } catch (err) {
    console.error("[Redis] Error closing connections:", err);
  }
}
