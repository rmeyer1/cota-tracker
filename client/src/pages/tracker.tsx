import { useState } from "react";
import { useUserLocation } from "@/hooks/use-location";
import { useTrackerData } from "@/hooks/useTrackerData";
import { useStaticAssets } from "@/hooks/useStaticAssets";
import { useSelectedRouteShape } from "@/hooks/useSelectedRouteShape";
import { useVehiclePresentation } from "@/hooks/useVehiclePresentation";
import { useViewportHeight } from "@/hooks/useViewportHeight";
import { TrackerMapSection } from "@/components/tracker/TrackerMapSection";
import { HudShell } from "@/ui/hud/HudShell";
import { useTheme } from "@/hooks/use-theme";

export default function TrackerPage() {
  const { location } = useUserLocation();
  const { theme } = useTheme();
  const viewportHeight = useViewportHeight();
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [showCameras, setShowCameras] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [mapControls, setMapControls] = useState<any>(null);
  const data = useTrackerData();
  const assets = useStaticAssets(data.staticVersion);
  const layers = useSelectedRouteShape(selectedRouteId, data.routes, assets, showOverview);
  const presentation = useVehiclePresentation(
    data.vehicles, data.routes, data.feedTimeMs, data.freshness
  );

  return (
    <div
      className="relative h-dvh w-dvh overflow-hidden"
      data-testid="tracker-page"
      style={{ background: "var(--hud-map-bg)" }}
    >
      <TrackerMapSection
        vehicles={data.vehicles}
        routeShapes={layers.shapes}
        overviewShapes={layers.overview}
        routeStops={layers.stops}
        userLocation={location}
        selectedRouteId={selectedRouteId}
        theme={theme}
        routeColorMap={presentation.routeColorMap}
        trafficIncidents={data.traffic.incidents}
        trafficCameras={data.traffic.cameras}
        showCameras={showCameras}
        isLoading={data.vehiclesLoading}
        vehicleCount={data.vehicles.length}
        onMapReady={setMapControls}
      />
      <HudShell
        routes={data.routes}
        selectedRouteId={selectedRouteId}
        vehicleCounts={presentation.vehicleCounts}
        vehicleTotal={data.vehicles.length}
        freshness={presentation.freshness}
        showCameras={showCameras}
        onToggleCameras={() => setShowCameras((v) => !v)}
        showOverview={showOverview}
        onToggleOverview={() => setShowOverview((v) => !v)}
        onSelectRoute={setSelectedRouteId}
        onRecenter={() => mapControls?.recenter()}
        location={location}
        viewportHeight={viewportHeight}
      />
    </div>
  );
}
