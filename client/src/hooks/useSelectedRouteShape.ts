import { useMemo } from "react";
import { ROUTE_FALLBACK_HEX } from "@/config/mapLayers";
import {
  collectOverviewShapes,
  collectRouteShapes,
  collectRouteStops,
} from "@/domain/routeLayers";
import type { Route } from "./useTrackerData";
import type { StaticAssetsState } from "./useStaticAssets";
import type { RouteShape, RouteStopPoint } from "@/map/types";

export interface RouteLayerSelection {
  shapes: RouteShape[];
  overview: RouteShape[];
  stops: RouteStopPoint[];
}

const EMPTY: RouteLayerSelection = { shapes: [], overview: [], stops: [] };

function routeColorMap(routes: Route[]): Map<string, string> {
  const map = new Map<string, string>();
  routes.forEach((route) => {
    if (route.routeColor) map.set(route.routeId, route.routeColor);
  });
  return map;
}

/**
 * Derives the selected route's shapes (all directions), the optional all-routes
 * overview and the selected route's stops from versioned static bundles.
 */
export function useSelectedRouteShape(
  selectedRouteId: string | null,
  routes: Route[],
  assets: StaticAssetsState,
  showOverview: boolean
): RouteLayerSelection {
  return useMemo(() => {
    const { shapes: bundle, stops: stopBundle } = assets;
    if (!bundle) return EMPTY;
    const route = routes.find((candidate) => candidate.routeId === selectedRouteId);
    const color = route?.routeColor || ROUTE_FALLBACK_HEX;
    const name = route?.routeShortName || selectedRouteId || "";
    const shapes = collectRouteShapes(bundle, selectedRouteId, color, name);
    const overview = showOverview
      ? collectOverviewShapes(bundle, routeColorMap(routes), ROUTE_FALLBACK_HEX, selectedRouteId)
      : [];
    const stops = collectRouteStops(stopBundle, selectedRouteId);
    return {
      shapes: shapes.map((shape) => ({ ...shape, routeColor: color })),
      overview,
      stops,
    };
  }, [assets, routes, selectedRouteId, showOverview]);
}
