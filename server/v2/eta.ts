import {
  etaResponseV2Schema,
  type EtaEntryV2,
  type EtaResponseV2,
  type StopTimeUpdateV2,
  type TripMapV2,
  type TripUpdateV2,
  type VehicleFixV2,
} from "../../shared/contract";

export interface ServingStopTime {
  stopId: string;
  stopSequence: number | null;
  arrivalTime: number;
  departureTime: number | null;
  arrivalDelay: number | null;
}

export interface StopServingIndex {
  /** stopId -> tripId -> the trip's update for that stop, only for served stops. */
  byStop: Map<string, Map<string, ServingStopTime>>;
}

export interface EtaBuildOptions {
  stopId: string;
  nowSeconds: number;
  feedTimeMs: number;
  serverTime: number;
  staticVersion: string;
  tripIndex: TripMapV2 | null;
}

const MAX_ETAS = 10;
const SCHEDULED = 0;

/**
 * Builds the static lookup only for trips listed in `servedStopIdsByTrip`.
 * Trips missing from the map are unknown rather than silently "serves nothing",
 * so a partial static file never hides real feed stops.
 */
function buildKnownStopsMap(
  servedStopIdsByTrip?: Record<string, string[]>,
): Map<string, Set<string>> {
  const known = new Map<string, Set<string>>();
  for (const [tripId, stopIds] of Object.entries(servedStopIdsByTrip ?? {})) {
    known.set(tripId, new Set(stopIds));
  }
  return known;
}

function isScheduledUpdate(stu: StopTimeUpdateV2): boolean {
  return stu.scheduleRelationship === null || stu.scheduleRelationship === SCHEDULED;
}

function servesStop(
  tripId: string,
  stopId: string,
  knownStops: Map<string, Set<string>>,
): boolean {
  const known = knownStops.get(tripId);
  return !known || known.has(stopId);
}

function addServing(
  byStop: Map<string, Map<string, ServingStopTime>>,
  tripId: string,
  entry: ServingStopTime,
): void {
  let trips = byStop.get(entry.stopId);
  if (!trips) {
    trips = new Map();
    byStop.set(entry.stopId, trips);
  }
  if (!trips.has(tripId)) trips.set(tripId, entry);
}

function isEtaCandidate(vehicle: VehicleFixV2): boolean {
  return vehicle.tripId !== null;
}

/**
 * Indexes predicted arrivals per stop from TripUpdates. A trip is only indexed
 * for a stop when the feed lists a scheduled arrival for that stop and, when
 * static stop_times is supplied, the trip actually serves it.
 */
export function buildStopServingIndex(
  updates: TripUpdateV2[],
  servedStopIdsByTrip?: Record<string, string[]>,
): StopServingIndex {
  const byStop = new Map<string, Map<string, ServingStopTime>>();
  const knownStops = buildKnownStopsMap(servedStopIdsByTrip);
  for (const update of updates) {
    for (const stu of update.stopTimeUpdates) {
      if (!stu.stopId || stu.arrivalTime === null || !isScheduledUpdate(stu)) continue;
      if (!servesStop(update.tripId, stu.stopId, knownStops)) continue;
      addServing(byStop, update.tripId, {
        stopId: stu.stopId,
        stopSequence: stu.stopSequence,
        arrivalTime: stu.arrivalTime,
        departureTime: stu.departureTime,
        arrivalDelay: stu.arrivalDelay,
      });
    }
  }
  return { byStop };
}

function etaMinutesFor(predictedArrival: number, nowSeconds: number): number {
  const diff = predictedArrival - nowSeconds;
  return diff <= 0 ? 0 : Math.ceil(diff / 60);
}

function buildEntry(
  vehicle: VehicleFixV2,
  tripId: string,
  arrival: ServingStopTime,
  options: EtaBuildOptions,
): EtaEntryV2 {
  const trip = options.tripIndex?.[tripId];
  return {
    vehicleId: vehicle.id,
    routeId: vehicle.routeId,
    tripId,
    shapeId: vehicle.shapeId,
    directionId: trip?.directionId ?? vehicle.directionId,
    stopId: options.stopId,
    stopSequence: arrival.stopSequence,
    predictedArrivalTime: arrival.arrivalTime,
    predictedDepartureTime: arrival.departureTime,
    arrivalDelay: arrival.arrivalDelay,
    etaMinutes: etaMinutesFor(arrival.arrivalTime, options.nowSeconds),
    lat: vehicle.lat,
    lon: vehicle.lon,
  };
}

/** ETAs for a stop, only from vehicles whose trip update lists that stop. */
export function buildStopEtas(
  vehicles: VehicleFixV2[],
  index: StopServingIndex,
  options: EtaBuildOptions,
): EtaResponseV2 {
  const serving = index.byStop.get(options.stopId) ?? new Map<string, ServingStopTime>();
  const etas: EtaEntryV2[] = [];
  for (const vehicle of vehicles) {
    if (!isEtaCandidate(vehicle)) continue;
    const tripId = vehicle.tripId;
    if (!tripId) continue;
    const arrival = serving.get(tripId);
    if (!arrival) continue;
    etas.push(buildEntry(vehicle, tripId, arrival, options));
  }
  etas.sort(
    (a, b) =>
      a.predictedArrivalTime - b.predictedArrivalTime || a.vehicleId.localeCompare(b.vehicleId),
  );
  return etaResponseV2Schema.parse({
    v: 2,
    feedTime: Math.max(0, Math.floor(options.feedTimeMs / 1000)),
    serverTime: Math.max(0, Math.trunc(options.serverTime)),
    staticVersion: options.staticVersion,
    stopId: options.stopId,
    etas: etas.slice(0, MAX_ETAS),
  });
}
