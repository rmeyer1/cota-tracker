import { useCallback, useState } from "react";
import type { MapControls } from "@/map/types";
import { toggleRouteFilter } from "@/domain/vehicleFilter";

export interface SelectedStop {
  stopId: string;
  stopName: string;
}

export interface TrackerController {
  selectedRouteIds: string[];
  selectedVehicleId: string | null;
  followVehicleId: string | null;
  selectedStop: SelectedStop | null;
  liveMode: boolean;
  toggleRoute: (routeId: string) => void;
  clearRoutes: () => void;
  selectVehicle: (vehicleId: string) => void;
  closeVehicle: () => void;
  followVehicle: (vehicleId: string) => void;
  stopFollowing: () => void;
  showWholeLine: (routeId: string) => void;
  selectStop: (stop: SelectedStop) => void;
  closeStop: () => void;
  clearSelection: () => void;
  toggleLiveMode: () => void;
  setMapControls: (controls: MapControls | null) => void;
}

/** Owns selection, follow and route-filter state for the tracker page. */
export function useTrackerController(): TrackerController {
  const [selectedRouteIds, setSelectedRouteIds] = useState<string[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [followVehicleId, setFollowVehicleId] = useState<string | null>(null);
  const [selectedStop, setSelectedStop] = useState<SelectedStop | null>(null);
  const [liveMode, setLiveMode] = useState(false);
  const [, setControls] = useState<MapControls | null>(null);

  const toggleRoute = useCallback(
    (routeId: string) => setSelectedRouteIds((prev) => toggleRouteFilter(prev, routeId)),
    []
  );
  const clearRoutes = useCallback(() => setSelectedRouteIds([]), []);
  const selectVehicle = useCallback(
    (vehicleId: string) => {
      if (selectedVehicleId !== vehicleId) setFollowVehicleId(null);
      setSelectedVehicleId(vehicleId);
      setSelectedStop(null);
    },
    [selectedVehicleId]
  );
  const closeVehicle = useCallback(() => {
    setSelectedVehicleId(null);
    setFollowVehicleId(null);
  }, []);
  const followVehicle = useCallback((vehicleId: string) => setFollowVehicleId(vehicleId), []);
  const stopFollowing = useCallback(() => setFollowVehicleId(null), []);
  const showWholeLine = useCallback((routeId: string) => {
    setSelectedRouteIds([routeId]);
    setSelectedVehicleId(null);
    setFollowVehicleId(null);
  }, []);
  const selectStop = useCallback((stop: SelectedStop) => {
    setSelectedStop(stop);
    setSelectedVehicleId(null);
    setFollowVehicleId(null);
  }, []);
  const closeStop = useCallback(() => setSelectedStop(null), []);
  const clearSelection = useCallback(() => {
    setSelectedVehicleId(null);
    setFollowVehicleId(null);
    setSelectedStop(null);
  }, []);
  const toggleLiveMode = useCallback(() => setLiveMode((prev) => !prev), []);

  return {
    selectedRouteIds,
    selectedVehicleId,
    followVehicleId,
    selectedStop,
    liveMode,
    toggleRoute,
    clearRoutes,
    selectVehicle,
    closeVehicle,
    followVehicle,
    stopFollowing,
    showWholeLine,
    selectStop,
    closeStop,
    clearSelection,
    toggleLiveMode,
    setMapControls: setControls,
  };
}
