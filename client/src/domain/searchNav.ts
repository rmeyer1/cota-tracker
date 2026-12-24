import type { SearchGroups } from "./search";

export type SearchSelection =
  | { kind: "route"; routeId: string }
  | { kind: "stop"; stopId: string; stopName: string; lat: number; lon: number }
  | { kind: "place"; name: string; lat: number; lon: number };

export interface SearchNavItem {
  id: string;
  selection: SearchSelection;
}

/** Flattens grouped search results into one ordered list for arrow-key navigation. */
export function flattenSearchGroups(groups: SearchGroups | null): SearchNavItem[] {
  if (!groups) return [];
  const items: SearchNavItem[] = [];
  for (const hit of groups.routes) {
    items.push({
      id: `search-route-${hit.routeId}`,
      selection: { kind: "route", routeId: hit.routeId },
    });
  }
  for (const hit of groups.stops) {
    items.push({
      id: `search-stop-${hit.stopId}`,
      selection: {
        kind: "stop",
        stopId: hit.stopId,
        stopName: hit.stopName,
        lat: hit.lat,
        lon: hit.lon,
      },
    });
  }
  for (const hit of groups.places) {
    items.push({
      id: `search-place-${hit.id}`,
      selection: { kind: "place", name: hit.name, lat: hit.lat, lon: hit.lon },
    });
  }
  return items;
}

/** Moves the active option index within [0, length - 1]; -1 when empty. */
export function moveSearchIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return -1;
  const base = current < 0 ? (delta > 0 ? -1 : 0) : current;
  const next = Math.min(length - 1, Math.max(0, base + delta));
  return next;
}
