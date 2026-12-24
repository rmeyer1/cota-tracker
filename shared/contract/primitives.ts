import { z } from "zod";

export const directionIdSchema = z.union([z.literal(0), z.literal(1)]).nullable();

export type DirectionId = z.infer<typeof directionIdSchema>;
