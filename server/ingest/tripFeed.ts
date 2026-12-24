import { cacheTripUpdates } from "../redis-cache";
import { readFeedTime } from "../cache/feedCache";
import { acceptTripUpdatesFeed, getCachedTripUpdates } from "../cache/liveState";
import { decodeTripFeed } from "../gtfs-realtime-decoders";
import { toLegacyTripUpdates } from "../v1-adapter";
import type { TripUpdate } from "../gtfs-realtime-types";

const TRIP_UPDATES_URL =
  "https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/TripUpdate/TripUpdates.pb";

export async function fetchTripUpdates(): Promise<TripUpdate[]> {
  try {
    const response = await fetch(TRIP_UPDATES_URL);
    if (!response.ok) {
      console.error(`[GTFS-RT] Trip updates fetch failed: ${response.status}`);
      return getCachedTripUpdates();
    }

    const decoded = decodeTripFeed(Buffer.from(await response.arrayBuffer()));
    const legacy = toLegacyTripUpdates(decoded.items);
    const headerSeconds = readFeedTime(decoded.header as { timestamp?: unknown });
    acceptTripUpdatesFeed(decoded.items, legacy, headerSeconds > 0 ? headerSeconds * 1000 : 0);
    console.log(`[GTFS-RT] Fetched ${legacy.length} trip updates`);

    await cacheTripUpdates(legacy);

    return legacy;
  } catch (err) {
    console.error("[GTFS-RT] Error fetching trip updates:", err);
    return getCachedTripUpdates();
  }
}
