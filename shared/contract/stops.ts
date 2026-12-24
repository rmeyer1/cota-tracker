import { z } from "zod";

export const stopPointV2Schema = z
  .object({
    stopName: z.string().min(1),
    lat: z.number().finite().min(-90).max(90),
    lon: z.number().finite().min(-180).max(180),
  })
  .strict();

export const stopBundleV2Schema = z
  .object({
    v: z.literal(2),
    staticVersion: z.string().min(1),
    stops: z.record(z.string().min(1), stopPointV2Schema),
    routeStops: z.record(z.string().min(1), z.array(z.string().min(1))),
  })
  .strict()
  .superRefine((bundle, ctx) => {
    for (const [routeId, stopIds] of Object.entries(bundle.routeStops)) {
      stopIds.forEach((stopId, index) => {
        if (!bundle.stops[stopId]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `route ${routeId} references missing stop ${stopId}`,
            path: ["routeStops", routeId, index],
          });
        }
      });
    }
  });

export type StopPointV2 = z.infer<typeof stopPointV2Schema>;
export type StopBundleV2 = z.infer<typeof stopBundleV2Schema>;
