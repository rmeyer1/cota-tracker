import type { DecodedFeed } from "./cache/feedPoller";
import { getFeedMessageType } from "./gtfs-realtime-proto";
import type {
  ServiceAlert,
  TripUpdate,
  VehiclePosition,
} from "./gtfs-realtime-types";

const STATUS_MAP: Record<number, string> = {
  0: "INCOMING_AT",
  1: "STOPPED_AT",
  2: "IN_TRANSIT_TO",
};

const CAUSE_MAP: Record<number, string> = {
  1: "UNKNOWN",
  2: "OTHER",
  3: "TECHNICAL_PROBLEM",
  4: "STRIKE",
  5: "DEMONSTRATION",
  6: "ACCIDENT",
  7: "HOLIDAY",
  8: "WEATHER",
  9: "MAINTENANCE",
  10: "CONSTRUCTION",
  11: "POLICE_ACTIVITY",
  12: "MEDICAL_EMERGENCY",
};

const EFFECT_MAP: Record<number, string> = {
  1: "NO_SERVICE",
  2: "REDUCED_SERVICE",
  3: "SIGNIFICANT_DELAYS",
  4: "DETOUR",
  5: "ADDITIONAL_SERVICE",
  6: "MODIFIED_SERVICE",
  7: "OTHER",
  8: "UNKNOWN",
  9: "STOP_MOVED",
};

function decodeMessage(buffer: Buffer): any {
  return getFeedMessageType().decode(buffer);
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.length > 0) return value;
  }
  return "";
}

function numberOr(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function labelFor(map: Record<number, string>, code: unknown, fallback: string): string {
  if (code == null) return fallback;
  return map[numberOr(code)] ?? fallback;
}

function toVehiclePosition(entity: any): VehiclePosition | null {
  const v = entity.vehicle;
  if (!v) return null;
  const position = v.position;
  if (!position) return null;
  return {
    vehicleId: firstText(v.vehicle?.id, entity.id),
    tripId: firstText(v.trip?.tripId),
    routeId: firstText(v.trip?.routeId),
    latitude: position.latitude,
    longitude: position.longitude,
    bearing: numberOr(position.bearing),
    speed: numberOr(position.speed),
    timestamp: numberOr(v.timestamp),
    label: firstText(v.vehicle?.label),
    currentStopSequence: numberOr(v.currentStopSequence),
    stopId: firstText(v.stopId),
    currentStatus: labelFor(STATUS_MAP, v.currentStatus, "IN_TRANSIT_TO"),
  };
}

export function decodeVehicleFeed(buffer: Buffer): DecodedFeed<VehiclePosition> {
  const decoded = decodeMessage(buffer);
  const items: VehiclePosition[] = [];
  for (const entity of decoded.entity || []) {
    const position = toVehiclePosition(entity);
    if (position) items.push(position);
  }
  return { header: decoded.header, items };
}

function toStopTimeUpdate(stu: any) {
  return {
    stopId: firstText(stu.stopId),
    stopSequence: numberOr(stu.stopSequence),
    arrivalDelay: numberOr(stu.arrival?.delay),
    departureDelay: numberOr(stu.departure?.delay),
  };
}

export function decodeTripFeed(buffer: Buffer): DecodedFeed<TripUpdate> {
  const decoded = decodeMessage(buffer);
  const items: TripUpdate[] = [];
  for (const entity of decoded.entity || []) {
    const tu = entity.tripUpdate;
    if (!tu) continue;
    items.push({
      tripId: firstText(tu.trip?.tripId),
      routeId: firstText(tu.trip?.routeId),
      stopTimeUpdates: (tu.stopTimeUpdate || []).map(toStopTimeUpdate),
    });
  }
  return { header: decoded.header, items };
}

function collectInformedEntities(informed: any[] | undefined): {
  routeIds: string[];
  stopIds: string[];
} {
  const routeIds: string[] = [];
  const stopIds: string[] = [];
  for (const ie of informed || []) {
    if (ie.routeId) routeIds.push(ie.routeId);
    if (ie.stopId) stopIds.push(ie.stopId);
  }
  return { routeIds, stopIds };
}

function translationText(translated: any): string {
  return firstText(translated?.translation?.[0]?.text);
}

function toActivePeriod(ap: any): { start: number; end: number } {
  return { start: numberOr(ap.start), end: numberOr(ap.end) };
}

function toServiceAlert(entity: any): ServiceAlert | null {
  const a = entity.alert;
  if (!a) return null;
  const { routeIds, stopIds } = collectInformedEntities(a.informedEntity);
  return {
    id: entity.id,
    headerText: translationText(a.headerText),
    descriptionText: translationText(a.descriptionText),
    cause: labelFor(CAUSE_MAP, a.cause, "UNKNOWN"),
    effect: labelFor(EFFECT_MAP, a.effect, "UNKNOWN"),
    routeIds,
    stopIds,
    activePeriods: (a.activePeriod || []).map(toActivePeriod),
  };
}

export function decodeAlertFeed(buffer: Buffer): DecodedFeed<ServiceAlert> {
  const decoded = decodeMessage(buffer);
  const items: ServiceAlert[] = [];
  for (const entity of decoded.entity || []) {
    const alert = toServiceAlert(entity);
    if (alert) items.push(alert);
  }
  return { header: decoded.header, items };
}
