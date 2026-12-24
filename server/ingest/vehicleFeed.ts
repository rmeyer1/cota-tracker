import {
  cacheVehicles,
  publishVehicleUpdate,
  isRedisAvailable,
} from "../redis-cache";
import { broadcastVehicleUpdate } from "../websocket";
import { createFeedCache, readFeedTime } from "../cache/feedCache";
import { createFeedPoller } from "../cache/feedPoller";
import { acceptVehicleFeed, getCachedVehicles } from "../cache/liveState";
import { decodeVehicleFeed } from "../gtfs-realtime-decoders";
import { emitVehicleFeedUpdate } from "../feed-events";
import { toLegacyVehicles } from "../v1-adapter";
import type { RawVehiclePosition, VehiclePosition } from "../gtfs-realtime-types";

const VEHICLE_POSITIONS_URL =
  "https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/Vehicle/VehiclePositions.pb";

const vehicleFeedCache = createFeedCache<RawVehiclePosition>();

const vehiclePoller = createFeedPoller<RawVehiclePosition>({
  url: VEHICLE_POSITIONS_URL,
  cache: vehicleFeedCache,
  decode: decodeVehicleFeed,
  log: (message) => console.warn(message),
  onUpdate: async (update) => acceptVehicleUpdate(update),
});

async function acceptVehicleUpdate(update: {
  items: RawVehiclePosition[];
  feedTime: number;
  etag: string | null;
}): Promise<void> {
  const legacy = toLegacyVehicles(update.items);
  const feedTimeMs = update.feedTime > 0 ? update.feedTime * 1000 : Date.now();
  acceptVehicleFeed(update.items, legacy, feedTimeMs);
  console.log(`[GTFS-RT] Fetched ${update.items.length} vehicle positions`);
  broadcastVehicleUpdate(legacy, feedTimeMs);
  emitVehicleFeedUpdate(feedTimeMs);
  await cacheVehicles(legacy, update.feedTime);
  if (isRedisAvailable()) await publishVehicleUpdate(feedTimeMs);
}

export async function fetchVehiclePositions(): Promise<VehiclePosition[]> {
  const result = await vehiclePoller.poll();
  if (result.status === "failed") {
    console.error(`[GTFS-RT] Vehicle positions fetch failed: ${result.reason}`);
  }
  return getCachedVehicles();
}

export { vehicleFeedCache, readFeedTime };
