import type { Response } from "express";
import { REVALIDATE_CACHE_CONTROL } from "../static/contract";
import type { StaticBundleSet, StaticBundleStore } from "../static/store";

export const STATIC_UNAVAILABLE_BODY = {
  error: "Static bundles not loaded yet",
  code: "STATIC_NOT_LOADED",
} as const;

/** Returns the in-memory bundle or answers a fast structured 503 (no Postgres fallback). */
export function requireBundle(store: StaticBundleStore, res: Response): StaticBundleSet | null {
  const bundle = store.current();
  if (bundle) return bundle;
  res.setHeader("Cache-Control", REVALIDATE_CACHE_CONTROL);
  res.setHeader("Retry-After", "5");
  res.status(503).json(STATIC_UNAVAILABLE_BODY);
  return null;
}
