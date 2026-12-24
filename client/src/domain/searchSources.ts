import type { StopBundleV2 } from "@shared/contract";
import type { SearchStopSource } from "./search";

/** Flattens a stop bundle into searchable stop entries with coordinates. */
export function stopSearchSources(bundle: StopBundleV2 | null): SearchStopSource[] {
  if (!bundle) return [];
  const out: SearchStopSource[] = [];
  for (const [stopId, stop] of Object.entries(bundle.stops)) {
    out.push({ stopId, stopName: stop.stopName, lat: stop.lat, lon: stop.lon });
  }
  return out;
}
