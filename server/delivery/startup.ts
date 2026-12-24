import { storage } from "../storage";
import { downloadAndLoadGtfs } from "../gtfs-loader";
import { startPolling } from "../ingest/polling";

/** Ensures static GTFS is loaded and starts real-time polling. */
export async function initializeGtfs(): Promise<void> {
  try {
    if (!(await storage.hasData())) {
      console.log("[Init] No GTFS data found, downloading...");
      await downloadAndLoadGtfs();
    } else {
      console.log("[Init] GTFS data already loaded");
    }
    startPolling(10000);
  } catch (err) {
    console.error("[Init] Failed to initialize GTFS:", err);
    // Start polling anyway — the RT data doesn't depend on static data
    startPolling(10000);
  }
}
