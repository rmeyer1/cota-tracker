import type { RawVehiclePosition } from "../gtfs-realtime-types";
import type { StaticBundleSet } from "../static/store";
import type { TripMapV2 } from "../../shared/contract";

const MAX_UNRESOLVED_SAMPLES = 5;

export interface ShapeResolutionStats {
  staticVersion: string | null;
  trips: number;
  shapes: number;
  routes: number;
  vehicles: number;
  withTripId: number;
  tripMatched: number;
  shapeResolved: number;
  /** shapeResolved / withTripId rounded to 3 decimals; null without trip ids. */
  resolutionRate: number | null;
  unresolvedTripIds: string[];
}

type TripOutcome = "no-trip" | "unmatched" | "matched" | "resolved";

function classifyTrip(raw: RawVehiclePosition, trips: TripMapV2): TripOutcome {
  if (!raw.tripId) return "no-trip";
  const entry = trips[raw.tripId];
  if (!entry) return "unmatched";
  return entry.shapeId ? "resolved" : "matched";
}

function countStats(rawVehicles: RawVehiclePosition[], trips: TripMapV2) {
  const counts = { withTripId: 0, tripMatched: 0, shapeResolved: 0 };
  const unresolved = new Set<string>();
  for (const raw of rawVehicles) {
    const outcome = classifyTrip(raw, trips);
    if (outcome === "no-trip") continue;
    counts.withTripId++;
    if (outcome === "unmatched") {
      if (unresolved.size < MAX_UNRESOLVED_SAMPLES) unresolved.add(raw.tripId!);
      continue;
    }
    counts.tripMatched++;
    if (outcome === "resolved") counts.shapeResolved++;
  }
  return { counts, unresolved: [...unresolved] };
}

function sizeOf(record: Record<string, unknown> | undefined): number {
  return record ? Object.keys(record).length : 0;
}

/**
 * Counts how many live vehicle trip ids resolve to a static shape so a stale
 * or mismatched static feed is visible in /api/status instead of silent nulls.
 */
export function describeShapeResolution(
  rawVehicles: RawVehiclePosition[],
  bundle: StaticBundleSet | null,
): ShapeResolutionStats {
  const trips = bundle?.trips.trips ?? {};
  const { counts, unresolved } = countStats(rawVehicles, trips);
  const rate =
    counts.withTripId > 0 ? Math.round((counts.shapeResolved / counts.withTripId) * 1000) / 1000 : null;
  return {
    staticVersion: bundle?.staticVersion ?? null,
    trips: sizeOf(trips),
    shapes: sizeOf(bundle?.shapes.shapes),
    routes: sizeOf(bundle?.shapes.routeShapes),
    vehicles: rawVehicles.length,
    withTripId: counts.withTripId,
    tripMatched: counts.tripMatched,
    shapeResolved: counts.shapeResolved,
    resolutionRate: rate,
    unresolvedTripIds: unresolved,
  };
}
