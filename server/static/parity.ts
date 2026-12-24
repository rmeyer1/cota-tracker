import type { RawVehiclePosition } from "../gtfs-realtime-types";
import type { StaticBundleSet } from "./store";

export interface RouteParityDiagnostics {
  ok: boolean;
  catalogRoutes: number;
  tripRoutes: number;
  vehicleRoutes: number;
  missingFromCatalog: string[];
}

function collectTripRoutes(bundle: StaticBundleSet | null): Set<string> {
  const routes = new Set<string>();
  for (const trip of Object.values(bundle?.trips.trips ?? {})) routes.add(trip.routeId);
  return routes;
}

function collectVehicleRoutes(rawVehicles: RawVehiclePosition[]): Set<string> {
  const routes = new Set<string>();
  for (const raw of rawVehicles) if (raw.routeId) routes.add(raw.routeId);
  return routes;
}

/**
 * Compares route ids used by v2 trips and live vehicles against the routes
 * catalog so a missing route (e.g. 030) surfaces in /api/status.
 */
export function describeRouteParity(
  bundle: StaticBundleSet | null,
  rawVehicles: RawVehiclePosition[],
): RouteParityDiagnostics {
  const tripRoutes = collectTripRoutes(bundle);
  const vehicleRoutes = collectVehicleRoutes(rawVehicles);
  const catalog = bundle?.routesCatalog ?? {};
  const catalogRoutes = Object.keys(catalog).length;
  const missing = new Set<string>();
  for (const routeId of [...tripRoutes, ...vehicleRoutes]) {
    if (!Object.hasOwn(catalog, routeId)) missing.add(routeId);
  }
  return {
    ok: bundle !== null && catalogRoutes > 0 && missing.size === 0,
    catalogRoutes,
    tripRoutes: tripRoutes.size,
    vehicleRoutes: vehicleRoutes.size,
    missingFromCatalog: [...missing].sort(),
  };
}
