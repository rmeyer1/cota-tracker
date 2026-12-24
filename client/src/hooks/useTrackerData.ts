import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { TrafficIncident, TrafficCamera } from "@/components/BusMap";
import { deriveVehiclesWsUrl, VEHICLES_API_PATH } from "@/config/transportUrls";
import { apiUrl } from "@/lib/queryClient";
import { createSourceForLocation, type VehicleSource } from "@/transport";
import { fixtureRouteList } from "@/transport/fixtureRoutes";
import { useVehicleSnapshots } from "./useVehicleSnapshots";

export interface Route {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
  routeTextColor: string | null;
}

export type { Vehicle } from "@/transport";

export interface TrafficData {
  incidents: TrafficIncident[];
  cameras: TrafficCamera[];
  enabled: boolean;
}

interface RoutesResponse {
  routes: Route[];
}

const REFETCH_INTERVAL = 15000; // GTFS-RT feed SLA
const VEHICLE_POLL_INTERVAL = 30000;

function readLocation(): { search: string; hash: string } {
  if (typeof window === "undefined") return { search: "", hash: "" };
  return { search: window.location.search, hash: window.location.hash };
}

export function useTrackerData() {
  const [location] = useState(readLocation);
  const [source] = useState<VehicleSource>(() =>
    createSourceForLocation(location.search, location.hash, {
      live: {
        pollMs: VEHICLE_POLL_INTERVAL,
        url: apiUrl(VEHICLES_API_PATH),
        wsUrl: deriveVehiclesWsUrl(),
      },
    })
  );
  const {
    vehicles,
    snapshot,
    updatedAt,
    feedTimeMs,
    staticVersion,
    freshness,
    connected,
    hasSnapshot,
  } = useVehicleSnapshots(source);
  const {
    data: routesData,
    isLoading: routesLoading,
    error: routesError,
  } = useQuery<RoutesResponse>({
    queryKey: ["/api/routes"],
  });
  const {
    data: trafficData,
    isLoading: trafficLoading,
    error: trafficError,
  } = useQuery<TrafficData>({
    queryKey: ["/api/traffic"],
    refetchInterval: REFETCH_INTERVAL,
  });

  return {
    routes: routesData?.routes ?? (routesLoading ? [] : fixtureRouteList),
    vehicles,
    snapshot,
    traffic: {
      incidents: trafficData?.incidents || [],
      cameras: trafficData?.cameras || [],
      enabled: trafficData?.enabled ?? true,
    },
    hasSnapshot,
    routesLoading,
    routesError: routesError ? "Routes could not be loaded." : null,
    vehiclesLoading: !hasSnapshot,
    trafficLoading,
    trafficError: trafficError ? "Traffic layers could not be loaded." : null,
    vehiclesDataUpdatedAt: updatedAt,
    feedTimeMs,
    staticVersion,
    freshness,
    wsConnected: connected,
  };
}
