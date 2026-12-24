import { createHash } from "crypto";
import type { Request, Response } from "express";

/** Public snapshot caching: edge caches hold 15s, serve stale while revalidating. */
export const SNAPSHOT_CACHE_CONTROL =
  "public, max-age=0, s-maxage=15, stale-while-revalidate=30";

export function contentEtag(payload: string): string {
  return `W/"${createHash("sha1").update(payload).digest("hex")}"`;
}

function stripWeak(tag: string): string {
  return tag.startsWith("W/") ? tag.slice(2) : tag;
}

/** Weak comparison per RFC 9110, accepting tag lists and `*`. */
export function etagMatches(header: string | string[] | undefined, etag: string): boolean {
  if (!header) return false;
  const combined = Array.isArray(header) ? header.join(",") : header;
  const target = stripWeak(etag.trim());
  return combined.split(",").some((part) => {
    const candidate = part.trim();
    if (candidate === "*") return true;
    return stripWeak(candidate) === target;
  });
}

export interface CachedJsonOptions {
  etag?: string;
  cacheControl?: string;
}

/**
 * Sends JSON with an ETag and Cache-Control, answering matching conditional
 * GETs with a bodyless 304. Payload bytes are hashed only when no ETag is
 * supplied, so feed-derived tags avoid a serialization pass.
 */
export function sendCachedJson(
  req: Request,
  res: Response,
  body: unknown,
  options: CachedJsonOptions = {},
): void {
  if (res.headersSent || res.writableEnded) return;
  const payload = JSON.stringify(body);
  const etag = options.etag ?? contentEtag(payload);
  res.setHeader("Cache-Control", options.cacheControl ?? SNAPSHOT_CACHE_CONTROL);
  res.setHeader("ETag", etag);
  if (etagMatches(req.headers["if-none-match"], etag)) {
    res.status(304).end();
    return;
  }
  res.set("Content-Type", "application/json; charset=utf-8").send(payload);
}
