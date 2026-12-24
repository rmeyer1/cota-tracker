import { startPolling } from "./ingest/polling";

let initPromise: Promise<void> | null = null;

/** Starts real-time GTFS-RT polling; static bundles are loaded by the static subsystem. */
export function initializeGtfs(): Promise<void> {
  initPromise = Promise.resolve().then(() => startPolling(10000));
  return initPromise;
}

/** Resolves once startup polling has been kicked off. */
export function waitForGtfsInit(): Promise<void> {
  return initPromise ?? Promise.resolve();
}
