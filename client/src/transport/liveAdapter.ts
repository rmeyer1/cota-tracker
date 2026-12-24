import { z } from "zod";
import type { VehicleFixV2, VehiclesSnapshotV2 } from "@shared/contract";

const v1VehicleSchema = z.object({
  vehicleId: z.string(),
  tripId: z.string().nullable().optional(),
  routeId: z.string(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  bearing: z.number().finite().nullable().optional(),
  speed: z.number().finite().nullable().optional(),
  timestamp: z.number().finite().nullable().optional(),
  label: z.string().nullable().optional(),
  currentStopSequence: z.number().finite().nullable().optional(),
  stopId: z.string().nullable().optional(),
  currentStatus: z.string().nullable().optional(),
});

const v1VehiclesResponseSchema = z.object({
  vehicles: z.array(v1VehicleSchema),
  lastUpdated: z.number().finite().nullable().optional(),
  count: z.number().optional(),
});

const wsMessageSchema = z.object({
  type: z.literal("vehicle_update"),
  timestamp: z.number().finite().optional(),
  vehicles: z.array(v1VehicleSchema),
});

export type V1VehiclesResponse = z.infer<typeof v1VehiclesResponseSchema>;

function optionalText(value: string | null | undefined): string | null {
  return value && value.length > 0 ? value : null;
}

function optionalNumber(value: number | null | undefined): number | null {
  return value === null || value === undefined || !Number.isFinite(value) ? null : value;
}

function toStatus(value: string | null | undefined): VehicleFixV2["status"] {
  if (value === "INCOMING_AT" || value === "STOPPED_AT" || value === "IN_TRANSIT_TO") return value;
  return undefined;
}

export function adaptV1Vehicle(raw: z.infer<typeof v1VehicleSchema>): VehicleFixV2 {
  const fix: VehicleFixV2 = {
    id: raw.vehicleId,
    routeId: raw.routeId,
    tripId: optionalText(raw.tripId),
    shapeId: null,
    directionId: null,
    lat: Number(raw.latitude.toFixed(5)),
    lon: Number(raw.longitude.toFixed(5)),
    bearing: optionalNumber(raw.bearing),
    speed: optionalNumber(raw.speed),
    timestamp: raw.timestamp == null ? 0 : Math.max(0, Math.trunc(raw.timestamp)),
    stopId: optionalText(raw.stopId),
    stopSequence: optionalNumber(raw.currentStopSequence),
  };
  const status = toStatus(raw.currentStatus);
  if (status) fix.status = status;
  return fix;
}

export function adaptV1Response(payload: unknown, serverTime: number): VehiclesSnapshotV2 {
  const parsed = v1VehiclesResponseSchema.parse(payload);
  const lastUpdated = optionalNumber(parsed.lastUpdated);
  return {
    v: 2,
    feedTime: lastUpdated === null ? 0 : Math.max(0, Math.trunc(lastUpdated / 1000)),
    serverTime,
    staticVersion: "live-v1",
    vehicles: parsed.vehicles.map(adaptV1Vehicle),
  };
}

export function adaptWsMessage(payload: unknown, serverTime: number): VehiclesSnapshotV2 | null {
  const parsed = wsMessageSchema.safeParse(payload);
  if (!parsed.success) return null;
  const received = optionalNumber(parsed.data.timestamp);
  return adaptV1Response(
    { vehicles: parsed.data.vehicles, lastUpdated: received ?? serverTime },
    serverTime
  );
}
