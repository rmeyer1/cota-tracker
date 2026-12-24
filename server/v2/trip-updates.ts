import {
  tripUpdatesFeedV2Schema,
  type TripMapV2,
  type TripUpdatesFeedV2,
  type TripUpdateV2,
} from "../../shared/contract";
import type { RawStopTimeUpdate, RawTripUpdate } from "../gtfs-realtime-types";
import { MAX_ROUTE_STOP_UPDATES, MAX_ROUTE_TRIPS } from "../limits";

export interface TripUpdatesBuildOptions {
  feedTimeMs: number;
  serverTime: number;
  staticVersion: string;
  tripIndex: TripMapV2 | null;
  routeId?: string | null;
  tripId?: string | null;
}

function toStopTimeUpdate(raw: RawStopTimeUpdate) {
  return {
    stopId: raw.stopId,
    stopSequence: raw.stopSequence,
    arrivalTime: raw.arrivalTime,
    departureTime: raw.departureTime,
    arrivalDelay: raw.arrivalDelay,
    departureDelay: raw.departureDelay,
    scheduleRelationship: raw.scheduleRelationship,
  };
}

function toTripUpdate(
  raw: RawTripUpdate,
  tripIndex: TripMapV2 | null,
  stopLimit: number | null,
): TripUpdateV2 | null {
  const tripId = raw.tripId;
  if (!tripId) return null;
  const routeId = raw.routeId ?? tripIndex?.[tripId]?.routeId ?? null;
  if (!routeId) return null;
  const stopTimeUpdates = raw.stopTimeUpdates.map(toStopTimeUpdate);
  return {
    tripId,
    routeId,
    stopTimeUpdates:
      stopLimit === null
        ? stopTimeUpdates
        : [...stopTimeUpdates]
            .sort((a, b) => (a.stopSequence ?? 0) - (b.stopSequence ?? 0))
            .slice(0, stopLimit),
  };
}

function matchesFilter(trip: TripUpdateV2, routeId?: string | null, tripId?: string | null): boolean {
  if (routeId && trip.routeId !== routeId) return false;
  if (tripId && trip.tripId !== tripId) return false;
  return true;
}

/** Builds the v2 trip updates feed retaining predicted arrival/departure times. */
export function buildTripUpdatesFeed(
  rawUpdates: RawTripUpdate[],
  options: TripUpdatesBuildOptions,
): TripUpdatesFeedV2 {
  const trips: TripUpdateV2[] = [];
  const stopLimit = options.routeId && !options.tripId ? MAX_ROUTE_STOP_UPDATES : null;
  for (const raw of rawUpdates) {
    const trip = toTripUpdate(raw, options.tripIndex, stopLimit);
    if (!trip) continue;
    if (!matchesFilter(trip, options.routeId, options.tripId)) continue;
    trips.push(trip);
  }
  trips.sort((a, b) => a.tripId.localeCompare(b.tripId));
  const routeFiltered = Boolean(options.routeId && !options.tripId);
  return tripUpdatesFeedV2Schema.parse({
    v: 2,
    feedTime: Math.max(0, Math.floor(options.feedTimeMs / 1000)),
    serverTime: Math.max(0, Math.trunc(options.serverTime)),
    staticVersion: options.staticVersion,
    tripUpdates: routeFiltered ? trips.slice(0, MAX_ROUTE_TRIPS) : trips,
  });
}
