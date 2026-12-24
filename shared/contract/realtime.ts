import { z } from "zod";
import { directionIdSchema } from "./primitives";

const epochSeconds = z.number().int().nonnegative();
const nullableEpoch = epochSeconds.nullable();

export const stopTimeUpdateV2Schema = z
  .object({
    stopId: z.string().min(1).nullable(),
    stopSequence: z.number().int().nonnegative().nullable(),
    arrivalTime: nullableEpoch,
    departureTime: nullableEpoch,
    arrivalDelay: z.number().int().nullable(),
    departureDelay: z.number().int().nullable(),
    scheduleRelationship: z.number().int().min(0).max(2).nullable(),
  })
  .strict();

export const tripUpdateV2Schema = z
  .object({
    tripId: z.string().min(1),
    routeId: z.string().min(1),
    stopTimeUpdates: z.array(stopTimeUpdateV2Schema),
  })
  .strict();

export const tripUpdatesFeedV2Schema = z
  .object({
    v: z.literal(2),
    feedTime: epochSeconds,
    serverTime: epochSeconds,
    staticVersion: z.string().min(1),
    tripUpdates: z.array(tripUpdateV2Schema),
  })
  .strict();

export const etaEntryV2Schema = z
  .object({
    vehicleId: z.string().min(1),
    routeId: z.string().min(1),
    tripId: z.string().min(1),
    shapeId: z.string().min(1).nullable(),
    directionId: directionIdSchema,
    stopId: z.string().min(1),
    stopSequence: z.number().int().nonnegative().nullable(),
    predictedArrivalTime: epochSeconds,
    predictedDepartureTime: nullableEpoch,
    arrivalDelay: z.number().int().nullable(),
    etaMinutes: z.number().int().nonnegative(),
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
  })
  .strict();

export const etaResponseV2Schema = z
  .object({
    v: z.literal(2),
    feedTime: epochSeconds,
    serverTime: epochSeconds,
    staticVersion: z.string().min(1),
    stopId: z.string().min(1),
    etas: z.array(etaEntryV2Schema),
  })
  .strict();

export type StopTimeUpdateV2 = z.infer<typeof stopTimeUpdateV2Schema>;
export type TripUpdateV2 = z.infer<typeof tripUpdateV2Schema>;
export type TripUpdatesFeedV2 = z.infer<typeof tripUpdatesFeedV2Schema>;
export type EtaEntryV2 = z.infer<typeof etaEntryV2Schema>;
export type EtaResponseV2 = z.infer<typeof etaResponseV2Schema>;
