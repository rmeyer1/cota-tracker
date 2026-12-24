import {
  tripUpdatesFeedV2Schema,
  type TripMapV2,
  type TripUpdatesFeedV2,
  type TripUpdateV2,
} from "../../shared/contract";
import type { RawStopTimeUpdate, RawTripUpdate } from "../gtfs-realtime-types";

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
): TripUpdateV2 | null {
  const tripId = raw.tripId;
  if (!tripId) return null;
  const routeId = raw.routeId ?? tripIndex?.[tripId]?.routeId ?? null;
  if (!routeId) return null;
  return {
    tripId,
    routeId,
    stopTimeUpdates: raw.stopTimeUpdates.map(toStopTimeUpdate),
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
  for (const raw of rawUpdates) {
    const trip = toTripUpdate(raw, options.tripIndex);
    if (!trip) continue;
    if (!matchesFilter(trip, options.routeId, options.tripId)) continue;
    trips.push(trip);
  }
  trips.sort((a, b) => a.tripId.localeCompare(b.tripId));
  return tripUpdatesFeedV2Schema.parse({
    v: 2,
    feedTime: Math.max(0, Math.floor(options.feedTimeMs / 1000)),
    serverTime: Math.max(0, Math.trunc(options.serverTime)),
    staticVersion: options.staticVersion,
    tripUpdates: trips,
  });
}
