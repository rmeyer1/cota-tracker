import type { StopTimeUpdate, TripUpdate } from "../gtfs-realtime-types";
import { MAX_ROUTE_STOP_UPDATES } from "../limits";

export interface TripUpdateFilter {
  routeId: string | null;
  tripId: string | null;
}

function matchesFilter(update: TripUpdate, filter: TripUpdateFilter): boolean {
  if (filter.routeId && update.routeId !== filter.routeId) return false;
  if (filter.tripId && update.tripId !== filter.tripId) return false;
  return true;
}

function sortBySequence(updates: StopTimeUpdate[]): StopTimeUpdate[] {
  return [...updates].sort((a, b) => a.stopSequence - b.stopSequence);
}

/**
 * Filters legacy trip updates by route or trip. Route-filtered responses keep
 * the first 20 stops per trip in stop order so each stops array stays small;
 * trip-filtered and unfiltered requests are returned unchanged.
 */
export function filterLegacyTripUpdates(
  updates: TripUpdate[],
  filter: TripUpdateFilter,
): TripUpdate[] {
  const routeFiltered = Boolean(filter.routeId);
  return updates
    .filter((update) => matchesFilter(update, filter))
    .map((update) =>
      routeFiltered
        ? {
            ...update,
            stopTimeUpdates: sortBySequence(update.stopTimeUpdates).slice(
              0,
              MAX_ROUTE_STOP_UPDATES,
            ),
          }
        : update,
    );
}
