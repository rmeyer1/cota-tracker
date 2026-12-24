import { z } from "zod";
import { directionIdSchema } from "./primitives";

export const STATIC_BUNDLE_VERSION = 2 as const;

export const shapeGeometryV2Schema = z
  .object({
    lon: z.array(z.number().finite().min(-180).max(180)),
    lat: z.array(z.number().finite().min(-90).max(90)),
    cumM: z.array(z.number().finite().nonnegative()),
  })
  .strict()
  .superRefine((geometry, ctx) => {
    if (
      geometry.lon.length !== geometry.lat.length ||
      geometry.lon.length !== geometry.cumM.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "lon, lat and cumM must have equal length",
      });
      return;
    }
    for (let i = 1; i < geometry.cumM.length; i++) {
      if (geometry.cumM[i] < geometry.cumM[i - 1]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `cumM must be non-decreasing (index ${i})`,
          path: ["cumM", i],
        });
        return;
      }
    }
  });

export const routeShapeRefV2Schema = z
  .object({
    shapeId: z.string().min(1),
    directionId: directionIdSchema,
  })
  .strict();

export const shapeBundleV2Schema = z
  .object({
    v: z.literal(2),
    staticVersion: z.string().min(1),
    shapes: z.record(z.string().min(1), shapeGeometryV2Schema),
    routeShapes: z.record(z.string().min(1), z.array(routeShapeRefV2Schema)),
  })
  .strict()
  .superRefine((bundle, ctx) => {
    for (const [routeId, refs] of Object.entries(bundle.routeShapes)) {
      refs.forEach((ref, index) => {
        if (!bundle.shapes[ref.shapeId]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `route ${routeId} references missing shape ${ref.shapeId}`,
            path: ["routeShapes", routeId, index, "shapeId"],
          });
        }
      });
    }
  });

export const tripEntryV2Schema = z
  .object({
    routeId: z.string().min(1),
    shapeId: z.string().min(1).nullable(),
    directionId: directionIdSchema,
    headsign: z.string().nullable(),
  })
  .strict();

export const tripMapV2Schema = z.record(z.string().min(1), tripEntryV2Schema);

export const tripBundleV2Schema = z
  .object({
    v: z.literal(2),
    staticVersion: z.string().min(1),
    trips: tripMapV2Schema,
  })
  .strict();

export type ShapeGeometryV2 = z.infer<typeof shapeGeometryV2Schema>;
export type RouteShapeRefV2 = z.infer<typeof routeShapeRefV2Schema>;
export type ShapeBundleV2 = z.infer<typeof shapeBundleV2Schema>;
export type TripEntryV2 = z.infer<typeof tripEntryV2Schema>;
export type TripMapV2 = z.infer<typeof tripMapV2Schema>;
export type TripBundleV2 = z.infer<typeof tripBundleV2Schema>;
