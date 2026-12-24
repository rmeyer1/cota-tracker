import { useMemo } from "react";
import { ROUTE_FALLBACK_HEX } from "@/config/mapLayers";
import {
  collectOverviewShapes,
  collectRoutesShapes,
  collectRoutesStops,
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
 * Derives the filtered routes' shapes (all directions), the optional all-routes
 * overview and the filtered routes' stops from versioned static bundles.
 */
export function useSelectedRouteShape(
  selectedRouteIds: string[],
  routes: Route[],
  assets: StaticAssetsState,
  showOverview: boolean
): RouteLayerSelection {
  return useMemo(() => {
    const { shapes: bundle, stops: stopBundle } = assets;
    if (!bundle) return EMPTY;
    const colors = routeColorMap(routes);
    const shapes = collectRoutesShapes(bundle, selectedRouteIds, colors, ROUTE_FALLBACK_HEX);
    const overview = showOverview
      ? collectOverviewShapes(bundle, colors, ROUTE_FALLBACK_HEX, selectedRouteIds)
      : [];
    const stops = collectRoutesStops(stopBundle, selectedRouteIds);
    return { shapes, overview, stops };
  }, [assets, routes, selectedRouteIds, showOverview]);
}
