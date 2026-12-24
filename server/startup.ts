import { storage } from "./storage";
import { downloadAndLoadGtfs } from "./gtfs-loader";
import { startPolling } from "./ingest/polling";

let initPromise: Promise<void> | null = null;

/** Ensures static GTFS is loaded and starts real-time polling. */
export function initializeGtfs(): Promise<void> {
  initPromise = runInitialize();
  return initPromise;
}

/** Resolves once the startup GTFS load attempt finished (success or failure). */
export function waitForGtfsInit(): Promise<void> {
  return initPromise ?? Promise.resolve();
}

async function runInitialize(): Promise<void> {
  try {
    if (!(await storage.hasData())) {
      console.log("[Init] No GTFS data found, downloading...");
      const snapshot = await downloadAndLoadGtfs();
      if (snapshot) console.log(`[Init] Loaded GTFS static version ${snapshot.staticVersion}`);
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
