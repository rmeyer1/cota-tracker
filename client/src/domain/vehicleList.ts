import type { TripMapV2, VehiclesSnapshotV2 } from "@shared/contract";
import { routeBadgeLabel } from "./vehicleDetail";

export interface VehicleRouteSource {
  routeId: string;
  routeShortName: string;
  routeColor: string | null;
}

export interface VehicleListRow {
  vehicleId: string;
  routeId: string;
  routeBadge: string;
  routeColor: string | null;
  headsign: string | null;
}

export interface VehicleListInput {
  snapshot: VehiclesSnapshotV2 | null;
  routes: readonly VehicleRouteSource[];
  tripMap: TripMapV2 | null;
}

function headsignOf(tripId: string | null, tripMap: TripMapV2 | null): string | null {
  if (!tripId || !tripMap) return null;
  const head = tripMap[tripId]?.headsign?.trim() ?? "";
  return head.length > 0 ? head : null;
}

function badgeSortKey(badge: string): number {
  const parsed = parseInt(badge, 10);
  return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}

/**
 * Flattens the live snapshot into focusable list rows for the panel and sheet.
 * WebGL markers are not focusable, so this list is the keyboard alternative.
 */
export function buildVehicleList(input: VehicleListInput): VehicleListRow[] {
  if (!input.snapshot) return [];
  const colorByRoute = new Map<string, string | null>();
  for (const route of input.routes) colorByRoute.set(route.routeId, route.routeColor ?? null);
  const rows = input.snapshot.vehicles.map((fix) => ({
    vehicleId: fix.id,
    routeId: fix.routeId,
    routeBadge: routeBadgeLabel(fix.routeId, input.routes),
    routeColor: colorByRoute.get(fix.routeId) ?? null,
    headsign: headsignOf(fix.tripId, input.tripMap),
  }));
  rows.sort((a, b) => {
    const keyDiff = badgeSortKey(a.routeBadge) - badgeSortKey(b.routeBadge);
    if (keyDiff !== 0) return keyDiff;
    return a.routeBadge.localeCompare(b.routeBadge) || a.vehicleId.localeCompare(b.vehicleId);
  });
  return rows;
}
