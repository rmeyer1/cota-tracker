export interface RouteLike {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
}

export function sortRoutes<T extends RouteLike>(routes: readonly T[]): T[] {
  return [...routes].sort((a, b) => {
    const aNum = parseInt(a.routeShortName, 10);
    const bNum = parseInt(b.routeShortName, 10);
    if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) return aNum - bNum;
    return a.routeShortName.localeCompare(b.routeShortName);
  });
}

export function filterRoutes<T extends RouteLike>(routes: readonly T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...routes];
  return routes.filter(
    (route) =>
      route.routeShortName.toLowerCase().includes(needle) ||
      route.routeLongName.toLowerCase().includes(needle) ||
      route.routeId.toLowerCase().includes(needle)
  );
}

export function splitByActivity<T extends RouteLike>(
  routes: readonly T[],
  vehicleCounts: Record<string, number>
): { active: T[]; inactive: T[] } {
  const sorted = sortRoutes(routes);
  const active: T[] = [];
  const inactive: T[] = [];
  for (const route of sorted) {
    if ((vehicleCounts[route.routeId] ?? 0) > 0) active.push(route);
    else inactive.push(route);
  }
  return { active, inactive };
}
