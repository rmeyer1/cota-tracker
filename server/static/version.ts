import { createHash } from "node:crypto";

const SAFE_VERSION = /[^A-Za-z0-9._-]+/g;

/** Keeps feed_version safe for URLs and object keys without changing normal values. */
export function sanitizeVersion(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.replace(SAFE_VERSION, "-").replace(/^-+|-+$/g, "");
}

/** Stable content hash over named GTFS inputs, independent of input order. */
export function hashGtfsInputs(inputs: Record<string, string>): string {
  const hash = createHash("sha256");
  for (const name of Object.keys(inputs).sort()) {
    hash.update(name);
    hash.update("\0");
    hash.update(inputs[name]);
    hash.update("\0");
  }
  return `sha256-${hash.digest("hex").slice(0, 16)}`;
}

/** feed_info version when present; otherwise a content hash of the GTFS inputs. */
export function deriveStaticVersion(
  feedVersion: string | null | undefined,
  inputs: Record<string, string>,
): string {
  const fromFeed = sanitizeVersion(feedVersion ?? "");
  return fromFeed || hashGtfsInputs(inputs);
}
