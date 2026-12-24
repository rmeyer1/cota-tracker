import { fetchVehiclePositions } from "./vehicleFeed";
import { fetchTripUpdates } from "./tripFeed";
import { fetchServiceAlerts } from "./alertFeed";

let pollInterval: NodeJS.Timeout | null = null;

async function pollAll(): Promise<void> {
  await fetchVehiclePositions();
  await fetchTripUpdates();
  await fetchServiceAlerts();
}

export function startPolling(intervalMs = 15000): void {
  console.log(`[GTFS-RT] Starting real-time polling every ${intervalMs / 1000}s`);
  void pollAll();
  pollInterval = setInterval(() => {
    void pollAll();
  }, intervalMs);
}

export function stopPolling(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}
