import compression from "compression";
import type { Express } from "express";

export const COMPRESSION_THRESHOLD_BYTES = 1024;

/** Negotiates gzip/deflate responses for payloads above the threshold. */
export function installCompression(app: Express): void {
  app.use(compression({ threshold: COMPRESSION_THRESHOLD_BYTES }));
}
