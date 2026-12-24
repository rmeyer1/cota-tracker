import fs from "node:fs";
import path from "node:path";
import { buildShapeBundle, buildTripBundle } from "./bundle";
import type { ShapeBundleV2, StopBundleV2, TripBundleV2 } from "../../shared/contract";
import { parseFeedDates, parseFeedVersion, parseShapeRows, parseTripRows, type StaticFeedDates } from "./rows";
import { deriveStaticVersion } from "./version";
import { parseServedStopIds } from "./stop-serving";
import { buildStopBundle, buildStopsIndex, parseStopRows, type StopsIndex } from "./stops";
import { parseRoutesCatalog, type RoutesCatalog } from "./routes";

export interface StaticSnapshotInput {
  feedInfo: string;
  shapes: string;
  trips: string;
  routes: string;
  stopTimes?: string;
  stops?: string;
}

export interface StaticSnapshot {
  staticVersion: string;
  shapes: ShapeBundleV2;
  trips: TripBundleV2;
  /** routeId -> routes.txt row, parsed from the same routes.txt hashed into staticVersion. */
  routesCatalog: RoutesCatalog;
  /** stopId -> every stops.txt row, including stops not served by any trip. */
  stopsIndex: StopsIndex;
  stops?: StopBundleV2;
  /** tripId -> stopIds served, from stop_times.txt when supplied. */
  servedStopIdsByTrip?: Record<string, string[]>;
  /** feed_info.txt service window, used to detect an expired local feed. */
  feedDates?: StaticFeedDates;
}

function readOptional(dir: string, file: string): string {
  const full = path.join(dir, file);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf-8") : "";
}

/** Builds the full v2 shape/trip bundle pair from raw GTFS file contents. */
export function buildStaticSnapshot(input: StaticSnapshotInput): StaticSnapshot {
  const feedVersion = parseFeedVersion(input.feedInfo);
  const staticVersion = deriveStaticVersion(feedVersion, {
    "feed_info.txt": input.feedInfo,
    "routes.txt": input.routes,
    "shapes.txt": input.shapes,
    "trips.txt": input.trips,
  });
  const shapeRows = parseShapeRows(input.shapes);
  const tripRows = parseTripRows(input.trips);
  const routesCatalog = parseRoutesCatalog(input.routes);
  const routeIds = Object.keys(routesCatalog);
  const stopRows = input.stops === undefined ? undefined : parseStopRows(input.stops);
  const snapshot: StaticSnapshot = {
    staticVersion,
    shapes: buildShapeBundle(shapeRows, tripRows, staticVersion, routeIds),
    trips: buildTripBundle(tripRows, staticVersion),
    routesCatalog,
    stopsIndex: buildStopsIndex(stopRows ?? []),
    feedDates: parseFeedDates(input.feedInfo),
  };
  if (input.stopTimes !== undefined) {
    snapshot.servedStopIdsByTrip = parseServedStopIds(input.stopTimes);
    if (stopRows !== undefined) {
      snapshot.stops = buildStopBundle(
        stopRows,
        tripRows,
        snapshot.servedStopIdsByTrip,
        staticVersion,
        routeIds
      );
    }
  }
  return snapshot;
}

/** Reads GTFS text files from a directory (e.g. committed gtfs-data/ or extracted zip). */
export function loadStaticSnapshotFromDir(dir: string): StaticSnapshot | null {
  const shapes = readOptional(dir, "shapes.txt");
  const trips = readOptional(dir, "trips.txt");
  if (!shapes || !trips) return null;
  const stopTimesPath = path.join(dir, "stop_times.txt");
  const stopTimes = fs.existsSync(stopTimesPath)
    ? fs.readFileSync(stopTimesPath, "utf-8")
    : undefined;
  const stopsPath = path.join(dir, "stops.txt");
  const stops = fs.existsSync(stopsPath) ? fs.readFileSync(stopsPath, "utf-8") : undefined;
  return buildStaticSnapshot({
    feedInfo: readOptional(dir, "feed_info.txt"),
    shapes,
    trips,
    routes: readOptional(dir, "routes.txt"),
    stopTimes,
    stops,
  });
}
