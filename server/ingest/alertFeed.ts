import { cacheAlerts } from "../redis-cache";
import { acceptAlertsFeed, getCachedAlerts } from "../cache/liveState";
import { decodeAlertFeed } from "../gtfs-realtime-decoders";
import type { ServiceAlert } from "../gtfs-realtime-types";

const ALERTS_URL =
  "https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/Alert/Alerts.pb";

export async function fetchServiceAlerts(): Promise<ServiceAlert[]> {
  try {
    const response = await fetch(ALERTS_URL);
    if (!response.ok) {
      console.error(`[GTFS-RT] Alerts fetch failed: ${response.status}`);
      return getCachedAlerts();
    }

    const decoded = decodeAlertFeed(Buffer.from(await response.arrayBuffer()));
    acceptAlertsFeed(decoded.items);
    console.log(`[GTFS-RT] Fetched ${decoded.items.length} service alerts`);

    await cacheAlerts(decoded.items);

    return decoded.items;
  } catch (err) {
    console.error("[GTFS-RT] Error fetching service alerts:", err);
    return getCachedAlerts();
  }
}
