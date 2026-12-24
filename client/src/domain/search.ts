import { PLACES, type PlaceDefinition } from "./places";

export interface SearchRouteSource {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
}

export interface SearchStopSource {
  stopId: string;
  stopName: string;
  lat: number;
  lon: number;
}

export interface SearchRouteHit extends SearchRouteSource {
  kind: "route";
}

export interface SearchStopHit extends SearchStopSource {
  kind: "stop";
}

export interface SearchPlaceHit {
  kind: "place";
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
}

export interface SearchGroups {
  routes: SearchRouteHit[];
  stops: SearchStopHit[];
  places: SearchPlaceHit[];
  total: number;
}

export interface SearchSources {
  routes: readonly SearchRouteSource[];
  stops: readonly SearchStopSource[];
  places?: readonly PlaceDefinition[];
}

const MAX_ROUTES = 8;
const MAX_STOPS = 8;
const MAX_PLACES = 6;

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function isPrefix(haystack: string, needle: string): boolean {
  return haystack.startsWith(needle);
}

function routeMatches(route: SearchRouteSource, needle: string): boolean {
  return (
    route.routeShortName.toLowerCase().includes(needle) ||
    route.routeLongName.toLowerCase().includes(needle) ||
    route.routeId.toLowerCase().includes(needle)
  );
}

function routeRank(route: SearchRouteSource, needle: string): number {
  const short = route.routeShortName.toLowerCase();
  if (short === needle) return 0;
  if (isPrefix(short, needle)) return 1;
  if (route.routeLongName.toLowerCase().includes(needle)) return 2;
  return 3;
}

function placeMatches(place: PlaceDefinition, needle: string): boolean {
  if (place.name.toLowerCase().includes(needle)) return true;
  return place.aliases.some((alias) => alias.toLowerCase().includes(needle));
}

function placeRank(place: PlaceDefinition, needle: string): number {
  if (place.name.toLowerCase().startsWith(needle)) return 0;
  if (place.aliases.some((alias) => alias.toLowerCase() === needle)) return 1;
  return 2;
}

function searchRoutes(
  routes: readonly SearchRouteSource[],
  needle: string
): SearchRouteHit[] {
  return routes
    .filter((route) => routeMatches(route, needle))
    .sort((a, b) => routeRank(a, needle) - routeRank(b, needle))
    .slice(0, MAX_ROUTES)
    .map((route) => ({ ...route, kind: "route" as const }));
}

function searchStops(stops: readonly SearchStopSource[], needle: string): SearchStopHit[] {
  const hits: SearchStopHit[] = [];
  for (const stop of stops) {
    const name = stop.stopName.toLowerCase();
    if (!name.includes(needle)) continue;
    hits.push({ ...stop, kind: "stop" });
  }
  hits.sort((a, b) => {
    const aRank = isPrefix(a.stopName.toLowerCase(), needle) ? 0 : 1;
    const bRank = isPrefix(b.stopName.toLowerCase(), needle) ? 0 : 1;
    return aRank - bRank || a.stopName.localeCompare(b.stopName) || a.stopId.localeCompare(b.stopId);
  });
  return hits.slice(0, MAX_STOPS);
}

function searchPlaces(
  places: readonly PlaceDefinition[],
  needle: string
): SearchPlaceHit[] {
  return places
    .filter((place) => placeMatches(place, needle))
    .sort((a, b) => placeRank(a, needle) - placeRank(b, needle))
    .slice(0, MAX_PLACES)
    .map((place) => ({
      kind: "place" as const,
      id: place.id,
      name: place.name,
      category: place.category,
      lat: place.lat,
      lon: place.lon,
    }));
}

/**
 * Instant search across routes, stops and places. Results are grouped and
 * capped so large stop bundles never overwhelm the panel.
 */
export function searchAll(query: string, sources: SearchSources): SearchGroups {
  const needle = normalize(query);
  if (!needle) return { routes: [], stops: [], places: [], total: 0 };
  const routes = searchRoutes(sources.routes, needle);
  const stops = searchStops(sources.stops, needle);
  const places = searchPlaces(sources.places ?? PLACES, needle);
  return { routes, stops, places, total: routes.length + stops.length + places.length };
}

export function countSearchGroup(group: keyof Omit<SearchGroups, "total">): string {
  if (group === "routes") return "Routes";
  if (group === "stops") return "Stops";
  return "Places";
}
