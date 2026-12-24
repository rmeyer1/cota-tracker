import type { DecodedFeed } from "../cache/feedPoller";
import { getFeedMessageType } from "../gtfs-realtime-proto";
import type { ServiceAlert } from "../gtfs-realtime-types";
import { firstText, numberOrNull } from "./values";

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

function labelFor(map: Record<number, string>, code: unknown, fallback: string): string {
  const numeric = numberOrNull(code);
  if (numeric === null) return fallback;
  return map[numeric] ?? fallback;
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
  return { start: numberOrNull(ap?.start) ?? 0, end: numberOrNull(ap?.end) ?? 0 };
}

function toServiceAlert(entity: any): ServiceAlert | null {
  const alert = entity?.alert;
  if (!alert) return null;
  const { routeIds, stopIds } = collectInformedEntities(alert.informedEntity);
  return {
    id: entity.id,
    headerText: translationText(alert.headerText),
    descriptionText: translationText(alert.descriptionText),
    cause: labelFor(CAUSE_MAP, alert.cause, "UNKNOWN"),
    effect: labelFor(EFFECT_MAP, alert.effect, "UNKNOWN"),
    routeIds,
    stopIds,
    activePeriods: (alert.activePeriod || []).map(toActivePeriod),
  };
}

export function decodeAlertFeed(buffer: Buffer): DecodedFeed<ServiceAlert> {
  const decoded: any = getFeedMessageType().decode(buffer);
  const items: ServiceAlert[] = [];
  for (const entity of decoded.entity || []) {
    const alert = toServiceAlert(entity);
    if (alert) items.push(alert);
  }
  return { header: decoded.header, items };
}
