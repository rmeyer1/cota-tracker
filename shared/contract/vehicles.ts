import { z } from "zod";
import { directionIdSchema } from "./primitives";

export const vehicleStatusSchema = z.enum([
  "INCOMING_AT",
  "STOPPED_AT",
  "IN_TRANSIT_TO",
]);

export const vehicleFixV2Schema = z
  .object({
    id: z.string().min(1),
    routeId: z.string().min(1),
    tripId: z.string().min(1).nullable(),
    shapeId: z.string().min(1).nullable(),
    directionId: directionIdSchema,
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
    bearing: z.number().finite().min(0).max(360).nullable(),
    speed: z.number().finite().min(0).nullable(),
    timestamp: z.number().int().nonnegative(),
    stopId: z.string().min(1).nullable(),
    stopSequence: z.number().int().nonnegative().nullable(),
    status: vehicleStatusSchema.optional(),
  })
  .strict();

export const vehiclesSnapshotV2Schema = z
  .object({
    v: z.literal(2),
    feedTime: z.number().int().nonnegative(),
    serverTime: z.number().int().nonnegative(),
    staticVersion: z.string().min(1),
    vehicles: z.array(vehicleFixV2Schema),
  })
  .strict();

export const vehiclesSnapshotListV2Schema = z
  .array(vehiclesSnapshotV2Schema)
  .min(1);

export type VehicleStatusV2 = z.infer<typeof vehicleStatusSchema>;
export type VehicleFixV2 = z.infer<typeof vehicleFixV2Schema>;
export type VehiclesSnapshotV2 = z.infer<typeof vehiclesSnapshotV2Schema>;
