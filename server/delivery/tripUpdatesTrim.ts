import type { StopTimeUpdate, TripUpdate } from "../gtfs-realtime-types";
import { MAX_ROUTE_STOP_UPDATES, MAX_ROUTE_TRIPS } from "../limits";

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

function trimRouteTrip(update: TripUpdate): TripUpdate {
  return {
    ...update,
    stopTimeUpdates: sortBySequence(update.stopTimeUpdates).slice(0, MAX_ROUTE_STOP_UPDATES),
  };
}

/**
 * Filters legacy trip updates by route or trip. Route-filtered responses keep
 * a bounded, deterministic slice (first trips by tripId, first stops by
 * sequence) so live route feeds stay under 50 KB; trip-filtered and unfiltered
 * requests are returned unchanged.
 */
export function filterLegacyTripUpdates(
  updates: TripUpdate[],
  filter: TripUpdateFilter,
): TripUpdate[] {
  const matched = updates.filter((update) => matchesFilter(update, filter));
  if (!filter.routeId || filter.tripId) return matched;
  return matched
    .sort((a, b) => a.tripId.localeCompare(b.tripId))
    .slice(0, MAX_ROUTE_TRIPS)
    .map(trimRouteTrip);
}
