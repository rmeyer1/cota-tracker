import type { Freshness } from "@/domain/freshness";
import type { FeedBanner } from "@/domain/feedStatus";
import type { VehicleListRow } from "@/domain/vehicleList";
import type { HudRoute } from "./types";
import { SelectionAnnouncer } from "./SelectionAnnouncer";
import { DesktopHud } from "./DesktopHud";
import { MobileHud } from "./MobileHud";
import { HudOverlays } from "./HudOverlays";
import { useHudController } from "./useHudController";

interface HudShellProps {
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicleTotal: number;
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  banners: FeedBanner[];
  announcement: string;
  freshness: Freshness | null;
  showCameras: boolean;
  onToggleCameras: () => void;
  showOverview: boolean;
  onToggleOverview: () => void;
  liveMode: boolean;
  onToggleLiveMode: () => void;
  onSelectVehicle: (vehicleId: string) => void;
  onSelectStop: (stop: { stopId: string; stopName: string }) => void;
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
  onRecenter: () => void;
  location: { latitude: number; longitude: number } | null;
  viewportHeight: number;
}

/** Composes the floating glass HUD: desktop panel + pill bar, mobile top bar + sheet. */
export function HudShell(props: HudShellProps) {
  const { alerts, dismiss, weather, weatherLoading, metrics, state, update, toggle } =
    useHudController(props.viewportHeight);
  const selectVehicle = (vehicleId: string) => {
    update({ detent: "peek" });
    props.onSelectVehicle(vehicleId);
  };
  const selectStop = (stop: { stopId: string; stopName: string }) => {
    update({ detent: "peek" });
    props.onSelectStop(stop);
  };
  const shared = {
    routes: props.routes,
    selectedRouteIds: props.selectedRouteIds,
    vehicleCounts: props.vehicleCounts,
    vehicles: props.vehicles,
    selectedVehicleId: props.selectedVehicleId,
    alerts,
    banners: props.banners,
    location: props.location,
    onToggleRoute: props.onToggleRoute,
    onClearRoutes: props.onClearRoutes,
    onDismissAlert: dismiss,
    onSelectVehicle: selectVehicle,
    onSelectStop: selectStop,
  };

  return (
    <>
      <SelectionAnnouncer message={props.announcement} />
      <DesktopHud
        {...shared}
        vehicleTotal={props.vehicleTotal}
        freshness={props.freshness}
        overlay={state}
        onToggle={toggle}
        onRecenter={props.onRecenter}
      />
      <HudOverlays
        state={state}
        alerts={alerts}
        onDismissAlert={dismiss}
        onClose={(key) => update({ [key]: false })}
        weather={weather}
        weatherLoading={weatherLoading}
        showCameras={props.showCameras}
        onToggleCameras={props.onToggleCameras}
        showOverview={props.showOverview}
        onToggleOverview={props.onToggleOverview}
        liveMode={props.liveMode}
        onToggleLiveMode={props.onToggleLiveMode}
        location={props.location}
      />
      <MobileHud
        {...shared}
        freshness={props.freshness}
        layersOpen={state.layers}
        detent={state.detent}
        tab={state.tab}
        metrics={metrics}
        onToggleLayers={() => toggle("layers")}
        onDetentChange={(detent) => update({ detent })}
        onTabChange={(tab) => update({ tab })}
      />
    </>
  );
}
