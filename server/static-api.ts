import type { Express, Request, Response } from "express";
import { IMMUTABLE_CACHE_CONTROL, REVALIDATE_CACHE_CONTROL } from "./static/contract";
import { staticBundles, type StaticBundleStore } from "./static/store";

type BundleKind = "shapes" | "trips" | "stops";

export interface StaticApiDeps {
  store: StaticBundleStore;
}

function bundleFor(store: StaticBundleStore, kind: BundleKind, version: string): unknown {
  const set = store.byVersion(version);
  if (!set) return null;
  if (kind === "shapes") return set.shapes;
  if (kind === "trips") return set.trips;
  return set.stops ?? null;
}

function requestedVersion(req: Request): string {
  const raw = req.query.version;
  if (Array.isArray(raw)) return String(raw[0] ?? "").trim();
  return typeof raw === "string" ? raw.trim() : "";
}

function handleStaticRequest(
  req: Request,
  res: Response,
  store: StaticBundleStore,
  kind: BundleKind,
): void {
  const requested = requestedVersion(req);
  const version = requested || store.current()?.staticVersion;
  if (!version) {
    res.setHeader("Cache-Control", REVALIDATE_CACHE_CONTROL);
    res.status(503).json({ error: "Static bundles not loaded yet" });
    return;
  }
  const bundle = bundleFor(store, kind, version);
  if (!bundle) {
    res.setHeader("Cache-Control", REVALIDATE_CACHE_CONTROL);
    res.status(404).json({
      error: "Unknown staticVersion",
      staticVersion: version,
      current: store.current()?.staticVersion ?? null,
    });
    return;
  }
  // Unversioned requests revalidate so clients notice a new staticVersion.
  res.setHeader("Cache-Control", requested ? IMMUTABLE_CACHE_CONTROL : REVALIDATE_CACHE_CONTROL);
  res.json(bundle);
}

/** Registers additive v2 immutable static shape/trip bundle endpoints. */
export function registerStaticV2Routes(
  app: Express,
  deps: StaticApiDeps = { store: staticBundles },
): void {
  app.get("/api/v2/static/shapes", (req, res) => {
    handleStaticRequest(req, res, deps.store, "shapes");
  });
  app.get("/api/v2/static/trips", (req, res) => {
    handleStaticRequest(req, res, deps.store, "trips");
  });
  app.get("/api/v2/static/stops", (req, res) => {
    handleStaticRequest(req, res, deps.store, "stops");
  });
}
