import type { DecodedFeed } from "../cache/feedPoller";
import { getFeedMessageType } from "../gtfs-realtime-proto";
import type { RawStopTimeUpdate, RawTripUpdate } from "../gtfs-realtime-types";
import { ownEpoch, ownInt, textOrNull } from "./values";

function toStopTimeUpdate(stu: any): RawStopTimeUpdate {
  return {
    stopId: textOrNull(stu?.stopId),
    stopSequence: ownInt(stu, "stopSequence"),
    arrivalDelay: ownInt(stu?.arrival, "delay"),
    departureDelay: ownInt(stu?.departure, "delay"),
    arrivalTime: ownEpoch(stu?.arrival, "time"),
    departureTime: ownEpoch(stu?.departure, "time"),
    scheduleRelationship: ownInt(stu, "scheduleRelationship"),
  };
}

export function decodeTripFeed(buffer: Buffer): DecodedFeed<RawTripUpdate> {
  const decoded: any = getFeedMessageType().decode(buffer);
  const items: RawTripUpdate[] = [];
  for (const entity of decoded.entity || []) {
    const tripUpdate = entity.tripUpdate;
    if (!tripUpdate) continue;
    items.push({
      tripId: textOrNull(tripUpdate.trip?.tripId),
      routeId: textOrNull(tripUpdate.trip?.routeId),
      stopTimeUpdates: (tripUpdate.stopTimeUpdate || []).map(toStopTimeUpdate),
    });
  }
  return { header: decoded.header, items };
}
