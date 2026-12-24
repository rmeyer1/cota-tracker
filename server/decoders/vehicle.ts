import type { DecodedFeed } from "../cache/feedPoller";
import { getFeedMessageType } from "../gtfs-realtime-proto";
import type { RawVehiclePosition } from "../gtfs-realtime-types";
import {
  firstText,
  hasOwn,
  ownDirection,
  ownEpoch,
  ownInt,
  ownNumber,
  numberOrNull,
  statusOrNull,
  textOrNull,
} from "./values";

function toCoordinates(position: any): { latitude: number; longitude: number } | null {
  if (!position) return null;
  const latitude = numberOrNull(position.latitude);
  const longitude = numberOrNull(position.longitude);
  if (latitude === null || longitude === null) return null;
  return { latitude, longitude };
}

function toCurrentStatus(vehicle: any): RawVehiclePosition["currentStatus"] {
  if (!hasOwn(vehicle, "currentStatus")) return null;
  return statusOrNull(vehicle.currentStatus);
}

function toVehiclePosition(entity: any): RawVehiclePosition | null {
  const vehicle = entity?.vehicle;
  if (!vehicle) return null;
  const coordinates = toCoordinates(vehicle.position);
  if (!coordinates) return null;
  return {
    vehicleId: firstText(vehicle.vehicle?.id, entity.id),
    tripId: textOrNull(vehicle.trip?.tripId),
    routeId: textOrNull(vehicle.trip?.routeId),
    directionId: ownDirection(vehicle.trip),
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    bearing: ownNumber(vehicle.position, "bearing"),
    speed: ownNumber(vehicle.position, "speed"),
    timestamp: ownEpoch(vehicle, "timestamp") ?? 0,
    label: firstText(vehicle.vehicle?.label),
    currentStopSequence: ownInt(vehicle, "currentStopSequence"),
    stopId: textOrNull(vehicle.stopId),
    currentStatus: toCurrentStatus(vehicle),
  };
}

export function decodeVehicleFeed(buffer: Buffer): DecodedFeed<RawVehiclePosition> {
  const decoded: any = getFeedMessageType().decode(buffer);
  const items: RawVehiclePosition[] = [];
  for (const entity of decoded.entity || []) {
    const position = toVehiclePosition(entity);
    if (position) items.push(position);
  }
  return { header: decoded.header, items };
}
