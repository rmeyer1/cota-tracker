import type { TripMapV2, VehicleFixV2, VehicleStatusV2 } from "@shared/contract";
import { formatAge } from "./freshness";

export interface VehicleRouteSource {
  routeId: string;
  routeShortName: string;
  routeColor: string | null;
}

export interface StopNameSource {
  stopName: string;
}

export interface VehicleDetailInput {
  fix: VehicleFixV2 | null;
  routes: readonly VehicleRouteSource[];
  tripMap: TripMapV2 | null;
  stops: Record<string, StopNameSource> | null;
  referenceTimeMs: number;
}

export interface VehicleDetail {
  vehicleId: string;
  routeId: string;
  routeBadge: string;
  routeColor: string | null;
  headsign: string | null;
  nextStop: { stopId: string; stopName: string } | null;
  fixAge: { seconds: number; label: string } | null;
  status: { code: VehicleStatusV2; label: string } | null;
  speedMph: number | null;
  bearing: number | null;
  tripId: string | null;
  stopSequence: number | null;
}

const STATUS_LABELS: Record<VehicleStatusV2, string> = {
  INCOMING_AT: "Incoming at stop",
  STOPPED_AT: "Stopped at",
  IN_TRANSIT_TO: "In transit to",
};

export function routeBadgeLabel(routeId: string, routes: readonly VehicleRouteSource[]): string {
  const match = routes.find((route) => route.routeId === routeId);
  if (match?.routeShortName) return match.routeShortName;
  const stripped = routeId.replace(/^0+/, "");
  return stripped || routeId;
}

function headsignFor(fix: VehicleFixV2, tripMap: TripMapV2 | null): string | null {
  if (!fix.tripId || !tripMap) return null;
  const head = tripMap[fix.tripId]?.headsign?.trim() ?? "";
  return head.length > 0 ? head : null;
}

function nextStopFor(
  fix: VehicleFixV2,
  stops: Record<string, StopNameSource> | null
): { stopId: string; stopName: string } | null {
  if (!fix.stopId || !stops) return null;
  const stop = stops[fix.stopId];
  if (!stop?.stopName) return null;
  return { stopId: fix.stopId, stopName: stop.stopName };
}

function fixAgeFor(
  fix: VehicleFixV2,
  referenceTimeMs: number
): { seconds: number; label: string } | null {
  if (!fix.timestamp || fix.timestamp <= 0 || !Number.isFinite(referenceTimeMs)) return null;
  const seconds = Math.max(0, Math.floor((referenceTimeMs - fix.timestamp * 1000) / 1000));
  return { seconds, label: formatAge(seconds) };
}

function statusFor(fix: VehicleFixV2): { code: VehicleStatusV2; label: string } | null {
  if (!fix.status) return null;
  return { code: fix.status, label: STATUS_LABELS[fix.status] };
}

function speedMphFor(fix: VehicleFixV2): number | null {
  if (fix.speed === null || fix.speed === undefined || !Number.isFinite(fix.speed)) {
    return null;
  }
  return Math.round(fix.speed * 2.23694 * 10) / 10;
}

/**
 * Builds the focused vehicle card model from a raw fix. Absent feed fields stay
 * null so the UI hides them instead of showing fabricated status or speed.
 */
export function buildVehicleDetail(input: VehicleDetailInput): VehicleDetail | null {
  const { fix } = input;
  if (!fix) return null;
  const route = input.routes.find((candidate) => candidate.routeId === fix.routeId);
  return {
    vehicleId: fix.id,
    routeId: fix.routeId,
    routeBadge: routeBadgeLabel(fix.routeId, input.routes),
    routeColor: route?.routeColor ?? null,
    headsign: headsignFor(fix, input.tripMap),
    nextStop: nextStopFor(fix, input.stops),
    fixAge: fixAgeFor(fix, input.referenceTimeMs),
    status: statusFor(fix),
    speedMph: speedMphFor(fix),
    bearing: fix.bearing ?? null,
    tripId: fix.tripId,
    stopSequence: fix.stopSequence ?? null,
  };
}
