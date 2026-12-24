import { useMemo, useState, useEffect } from "react";
import type { Route, Vehicle } from "./useTrackerData";
import {
  computeFreshness,
  type Freshness,
  type FreshnessState,
} from "@/domain/freshness";

/**
 * Derives presentation-layer state from raw vehicle/route data:
 * vehicle counts per route, color map, and feed-time freshness.
 */
export function useVehiclePresentation(
  vehicles: Vehicle[],
  routes: Route[],
  feedTimeMs: number | undefined,
  connectionState?: FreshnessState
) {
  const vehicleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    vehicles.forEach((v) => {
      counts[v.routeId] = (counts[v.routeId] || 0) + 1;
    });
    return counts;
  }, [vehicles]);

  const routeColorMap = useMemo(() => {
    const map = new Map<string, string>();
    routes.forEach((r) => {
      if (r.routeColor) map.set(r.routeId, r.routeColor);
    });
    return map;
  }, [routes]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const freshness: Freshness | null = useMemo(
    () => computeFreshness(feedTimeMs, now, connectionState),
    [feedTimeMs, now, connectionState]
  );

  return { vehicleCounts, routeColorMap, freshness };
}
