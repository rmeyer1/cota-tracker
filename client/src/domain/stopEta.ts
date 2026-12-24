import type {
  EtaEntryV2,
  StopTimeUpdateV2,
  TripMapV2,
  TripUpdatesFeedV2,
  TripUpdateV2,
} from "@shared/contract";

export type ArrivalTimeStatus = "predicted" | "scheduled";

export interface StopEtaRow {
  vehicleId: string;
  routeId: string;
  tripId: string;
  headsign: string | null;
  stopId: string;
  arrivalTime: number;
  etaMinutes: number;
  status: ArrivalTimeStatus;
}

export interface StopEtaTimeline {
  stopId: string;
  rows: StopEtaRow[];
}

export interface StopEtaInput {
  stopId: string;
  etas: readonly EtaEntryV2[];
  tripUpdates?: readonly TripUpdatesFeedV2[] | null;
  tripMap?: TripMapV2 | null;
}

const SKIPPED = 1;
const SCHEDULED = 0;

function findTripUpdate(
  feeds: readonly TripUpdatesFeedV2[] | null | undefined,
  tripId: string
): TripUpdateV2 | null {
  if (!feeds) return null;
  for (const feed of feeds) {
    const match = feed.tripUpdates.find((trip) => trip.tripId === tripId);
    if (match) return match;
  }
  return null;
}

function matchingUpdate(
  trip: TripUpdateV2 | null,
  eta: EtaEntryV2
): StopTimeUpdateV2 | null {
  if (!trip) return null;
  return (
    trip.stopTimeUpdates.find(
      (update) =>
        update.stopId === eta.stopId &&
        (eta.stopSequence === null || update.stopSequence === eta.stopSequence)
    ) ??
    trip.stopTimeUpdates.find((update) => update.stopId === eta.stopId) ??
    null
  );
}

function statusForUpdate(update: StopTimeUpdateV2 | null): ArrivalTimeStatus | null {
  if (!update) return null;
  if (update.scheduleRelationship === SKIPPED) return null;
  return update.scheduleRelationship === SCHEDULED ? "scheduled" : "predicted";
}

function headsignFor(tripMap: TripMapV2 | null | undefined, tripId: string): string | null {
  const head = tripMap?.[tripId]?.headsign?.trim() ?? "";
  return head.length > 0 ? head : null;
}

/** Builds the stop ETA card timeline, marking scheduleRelationship=0 rows as scheduled. */
export function buildStopEtaTimeline(input: StopEtaInput): StopEtaTimeline {
  const rows: StopEtaRow[] = [];
  for (const eta of input.etas) {
    const update = matchingUpdate(findTripUpdate(input.tripUpdates, eta.tripId), eta);
    const status = statusForUpdate(update);
    if (update && status === null) continue;
    rows.push({
      vehicleId: eta.vehicleId,
      routeId: eta.routeId,
      tripId: eta.tripId,
      headsign: headsignFor(input.tripMap, eta.tripId),
      stopId: eta.stopId,
      arrivalTime: eta.predictedArrivalTime,
      etaMinutes: eta.etaMinutes,
      status: status ?? "predicted",
    });
  }
  rows.sort(
    (a, b) => a.arrivalTime - b.arrivalTime || a.vehicleId.localeCompare(b.vehicleId)
  );
  return { stopId: input.stopId, rows };
}

export interface NextStopRow {
  stopId: string;
  stopName: string;
  stopSequence: number | null;
  arrivalTime: number;
  status: ArrivalTimeStatus;
}

export interface NextStopsInput {
  feed: TripUpdatesFeedV2 | null;
  tripId: string | null;
  stops: Record<string, { stopName: string }> | null;
  afterStopSequence?: number | null;
  limit?: number;
}

const DEFAULT_NEXT_STOPS_LIMIT = 6;

/** Builds the NEXT STOPS timeline for one trip from real TripUpdates data. */
export function buildNextStops(input: NextStopsInput): NextStopRow[] {
  if (!input.feed || !input.tripId) return [];
  const trip = input.feed.tripUpdates.find((candidate) => candidate.tripId === input.tripId);
  if (!trip) return [];
  const after = input.afterStopSequence ?? null;
  const rows: NextStopRow[] = [];
  for (const update of trip.stopTimeUpdates) {
    if (!update.stopId || update.arrivalTime === null) continue;
    if (update.scheduleRelationship === SKIPPED) continue;
    if (after !== null && update.stopSequence !== null && update.stopSequence <= after) continue;
    rows.push({
      stopId: update.stopId,
      stopName: input.stops?.[update.stopId]?.stopName ?? update.stopId,
      stopSequence: update.stopSequence,
      arrivalTime: update.arrivalTime,
      status: update.scheduleRelationship === SCHEDULED ? "scheduled" : "predicted",
    });
  }
  rows.sort(
    (a, b) =>
      (a.stopSequence ?? Number.MAX_SAFE_INTEGER) -
        (b.stopSequence ?? Number.MAX_SAFE_INTEGER) || a.arrivalTime - b.arrivalTime
  );
  return rows.slice(0, input.limit ?? DEFAULT_NEXT_STOPS_LIMIT);
}
