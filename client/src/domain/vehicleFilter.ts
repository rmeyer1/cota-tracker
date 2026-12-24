import type { VehiclesSnapshotV2 } from "@shared/contract";

/** Adds or removes a route from the multi-select filter, preserving order. */
export function toggleRouteFilter(
  selected: readonly string[],
  routeId: string
): string[] {
  if (selected.includes(routeId)) {
    return selected.filter((id) => id !== routeId);
  }
  return [...selected, routeId];
}

export function matchesRouteFilter(routeId: string, selected: readonly string[]): boolean {
  return selected.length === 0 || selected.includes(routeId);
}

/** Live vehicle counts per route from the raw snapshot. */
export function countVehiclesByRoute(
  snapshot: VehiclesSnapshotV2 | null
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!snapshot) return counts;
  for (const fix of snapshot.vehicles) {
    counts[fix.routeId] = (counts[fix.routeId] ?? 0) + 1;
  }
  return counts;
}

export function totalVehicles(snapshot: VehiclesSnapshotV2 | null): number {
  return snapshot?.vehicles.length ?? 0;
}

/** Sums live vehicles across the filtered routes (or all routes when empty). */
export function filteredVehicleCount(
  counts: Record<string, number>,
  selected: readonly string[]
): number {
  if (selected.length === 0) {
    return Object.values(counts).reduce((sum, count) => sum + count, 0);
  }
  return selected.reduce((sum, routeId) => sum + (counts[routeId] ?? 0), 0);
}
