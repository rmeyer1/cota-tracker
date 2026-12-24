import type { Freshness } from "@/domain/freshness";
import type { HudRoute } from "./types";
import { DesktopHud } from "./DesktopHud";
import { MobileHud } from "./MobileHud";
import { HudOverlays } from "./HudOverlays";
import { useHudController } from "./useHudController";

interface HudShellProps {
  routes: HudRoute[];
  selectedRouteId: string | null;
  vehicleCounts: Record<string, number>;
  vehicleTotal: number;
  freshness: Freshness | null;
  showCameras: boolean;
  onToggleCameras: () => void;
  showOverview: boolean;
  onToggleOverview: () => void;
  onSelectRoute: (routeId: string | null) => void;
  onRecenter: () => void;
  location: { latitude: number; longitude: number } | null;
  viewportHeight: number;
}

/** Composes the floating glass HUD: desktop panel + pill bar, mobile top bar + sheet. */
export function HudShell(props: HudShellProps) {
  const { alerts, dismiss, weather, weatherLoading, metrics, state, update, toggle } =
    useHudController(props.viewportHeight);
  const shared = {
    routes: props.routes,
    selectedRouteId: props.selectedRouteId,
    vehicleCounts: props.vehicleCounts,
    alerts,
    location: props.location,
    onSelectRoute: props.onSelectRoute,
    onDismissAlert: dismiss,
  };

  return (
    <>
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
