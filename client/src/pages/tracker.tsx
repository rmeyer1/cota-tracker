import { useMemo, useRef, useState } from "react";
import { useTrackerData } from "@/hooks/useTrackerData";
import { useStaticAssets } from "@/hooks/useStaticAssets";
import { useSelectedRouteShape } from "@/hooks/useSelectedRouteShape";
import { useVehiclePresentation } from "@/hooks/useVehiclePresentation";
import { useViewportHeight } from "@/hooks/useViewportHeight";
import { useTrackerDerived } from "@/hooks/useTrackerDerived";
import { useTrackerController } from "@/hooks/useTrackerController";
import { useTrackerStatus } from "@/hooks/useTrackerStatus";
import { useEscapeClear } from "@/hooks/useEscapeClear";
import { useSearchBox, useSearchHotkey } from "@/hooks/useSearchBox";
import { useUserLocation } from "@/hooks/use-location";
import { useTheme } from "@/hooks/use-theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { TrackerMapSection } from "@/components/tracker/TrackerMapSection";
import { TrackerDetailDock } from "@/components/tracker/TrackerDetailDock";
import { HudShell } from "@/ui/hud/HudShell";
import { GlobalSearch } from "@/ui/hud/GlobalSearch";
import type { SearchSelection } from "@/ui/hud/SearchResults";
import type { MapControls } from "@/map/types";

const STOP_ZOOM = 16;
const PLACE_ZOOM = 14.5;

export default function TrackerPage() {
  const { location } = useUserLocation();
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const viewportHeight = useViewportHeight();
  const [filters, setFilters] = useState({ cameras: false, overview: false });
  const [mapControls, setMapControls] = useState<MapControls | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const data = useTrackerData();
  const assets = useStaticAssets(data.staticVersion);
  const controller = useTrackerController();
  const layers = useSelectedRouteShape(controller.selectedRouteIds, data.routes, assets, filters.overview);
  const presentation = useVehiclePresentation(data.vehicles, data.routes, data.feedTimeMs, data.freshness);
  const derived = useTrackerDerived(data.snapshot, controller.selectedVehicleId, data.routes, assets);
  const search = useSearchBox(data.routes, derived.stopSources);
  useSearchHotkey(searchInputRef);
  const status = useTrackerStatus({
    snapshot: data.snapshot,
    routes: data.routes,
    assets,
    freshness: presentation.freshness,
    hasSnapshot: data.hasSnapshot,
    selectedVehicleId: controller.selectedVehicleId,
    selectedDetail: derived.selectedDetail,
    selectedStop: controller.selectedStop,
    selectedRouteIds: controller.selectedRouteIds,
    errors: [data.routesError, data.trafficError],
  });
  useEscapeClear(controller.clearSelection);
  const nowMs = useMemo(() => Date.now(), [data.snapshot]);

  const handlePick = (selection: SearchSelection) => {
    if (selection.kind === "route") {
      controller.toggleRoute(selection.routeId);
      return;
    }
    if (!mapControls) return;
    if (selection.kind === "stop") {
      controller.selectStop({ stopId: selection.stopId, stopName: selection.stopName });
      mapControls.focus(selection.lat, selection.lon, STOP_ZOOM);
      return;
    }
    mapControls.focus(selection.lat, selection.lon, PLACE_ZOOM);
  };

  const searchProps = {
    query: search.query,
    groups: search.groups,
    inputRef: searchInputRef,
    onQueryChange: search.setQuery,
    onPick: handlePick,
  };

  return (
    <div
      className="relative h-dvh w-full overflow-hidden"
      data-testid="tracker-page"
      style={{ background: "var(--hud-map-bg)" }}
    >
      <TrackerMapSection
        snapshot={data.snapshot}
        shapesBundle={assets.shapes}
        routeShapes={layers.shapes}
        overviewShapes={layers.overview}
        routeStops={layers.stops}
        userLocation={location}
        selectedRouteIds={controller.selectedRouteIds}
        selectedVehicleId={controller.selectedVehicleId}
        followVehicleId={controller.followVehicleId}
        liveMode={controller.liveMode}
        reducedMotion={reducedMotion}
        theme={theme}
        routeColorMap={presentation.routeColorMap}
        trafficIncidents={data.traffic.incidents}
        trafficCameras={data.traffic.cameras}
        showCameras={filters.cameras}
        isLoading={data.vehiclesLoading}
        onVehicleClick={controller.selectVehicle}
        onFollowExit={controller.stopFollowing}
        onStopClick={controller.selectStop}
        onMapReady={(controls) => {
          setMapControls(controls);
          controller.setMapControls(controls);
        }}
      />
      <GlobalSearch {...searchProps} />
      <TrackerDetailDock
        detail={derived.selectedDetail}
        following={Boolean(controller.followVehicleId)}
        selectedStop={controller.selectedStop}
        routes={data.routes}
        stopBundle={assets.stops}
        tripMap={assets.trips?.trips ?? null}
        nowMs={nowMs}
        onFollow={() => {
          if (!controller.selectedVehicleId) return;
          if (controller.followVehicleId) controller.stopFollowing();
          else controller.followVehicle(controller.selectedVehicleId);
        }}
        onWholeLine={() => {
          if (derived.selectedDetail) controller.showWholeLine(derived.selectedDetail.routeId);
        }}
        onCloseVehicle={controller.closeVehicle}
        onCloseStop={controller.closeStop}
      />
      <HudShell
        routes={data.routes}
        selectedRouteIds={controller.selectedRouteIds}
        vehicleCounts={derived.vehicleCounts}
        vehicleTotal={derived.vehicleTotal}
        vehicles={status.vehicleRows}
        selectedVehicleId={controller.selectedVehicleId}
        banners={status.banners}
        announcement={status.announcement}
        freshness={presentation.freshness}
        showCameras={filters.cameras}
        onToggleCameras={() => setFilters((f) => ({ ...f, cameras: !f.cameras }))}
        showOverview={filters.overview}
        onToggleOverview={() => setFilters((f) => ({ ...f, overview: !f.overview }))}
        liveMode={controller.liveMode}
        onToggleLiveMode={controller.toggleLiveMode}
        onSelectVehicle={controller.selectVehicle}
        onSelectStop={controller.selectStop}
        onToggleRoute={controller.toggleRoute}
        onClearRoutes={controller.clearRoutes}
        onRecenter={() => mapControls?.recenter()}
        location={location}
        viewportHeight={viewportHeight}
      />
    </div>
  );
}
