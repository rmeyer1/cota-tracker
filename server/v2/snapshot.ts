import {
  vehiclesSnapshotV2Schema,
  type DirectionId,
  type TripEntryV2,
  type TripMapV2,
  type VehicleFixV2,
  type VehiclesSnapshotV2,
} from "../../shared/contract";
import type { RawVehiclePosition } from "../gtfs-realtime-types";

export interface SnapshotBuildOptions {
  feedTimeMs: number;
  serverTime: number;
  staticVersion: string;
  tripIndex: TripMapV2 | null;
}

export function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeBearing(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value < 0 || value > 360) return null;
  const rounded = round1(value);
  return rounded > 360 ? null : rounded;
}

function normalizeSpeed(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null;
  return round2(value);
}

function resolveDirection(
  raw: RawVehiclePosition,
  trip: TripEntryV2 | undefined,
): DirectionId {
  return trip ? trip.directionId ?? raw.directionId : raw.directionId;
}

/** Unknown or CYCLING default status is reported as absent, never invented. */
export function buildVehicleFix(
  raw: RawVehiclePosition,
  tripIndex: TripMapV2 | null,
): VehicleFixV2 | null {
  const trip = raw.tripId ? tripIndex?.[raw.tripId] : undefined;
  const routeId = raw.routeId ?? trip?.routeId ?? null;
  if (!routeId) return null;
  const fix: VehicleFixV2 = {
    id: raw.vehicleId,
    routeId,
    tripId: raw.tripId,
    shapeId: trip?.shapeId ?? null,
    directionId: resolveDirection(raw, trip),
    lat: round5(raw.latitude),
    lon: round5(raw.longitude),
    bearing: normalizeBearing(raw.bearing),
    speed: normalizeSpeed(raw.speed),
    timestamp: raw.timestamp,
    stopId: raw.stopId,
    stopSequence: raw.currentStopSequence,
  };
  if (raw.currentStatus !== null) fix.status = raw.currentStatus;
  return fix;
}

/** Builds a contract-validated v2 snapshot from honest raw vehicle positions. */
export function buildVehiclesSnapshot(
  rawVehicles: RawVehiclePosition[],
  options: SnapshotBuildOptions,
): VehiclesSnapshotV2 {
  const vehicles: VehicleFixV2[] = [];
  for (const raw of rawVehicles) {
    const fix = buildVehicleFix(raw, options.tripIndex);
    if (fix) vehicles.push(fix);
  }
  return vehiclesSnapshotV2Schema.parse({
    v: 2,
    feedTime: Math.max(0, Math.floor(options.feedTimeMs / 1000)),
    serverTime: Math.max(0, Math.trunc(options.serverTime)),
    staticVersion: options.staticVersion,
    vehicles,
  });
}
