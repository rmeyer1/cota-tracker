import type { Freshness } from "@/domain/freshness";
import type { FeedBanner } from "@/domain/feedStatus";
import type { VehicleListRow } from "@/domain/vehicleList";
import type { HudAlert, HudRoute } from "./types";
import { DesktopPanel } from "./DesktopPanel";
import { DesktopPillBar } from "./DesktopPillBar";
import type { OverlayVisibility } from "./HudOverlays";

interface DesktopHudProps {
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicleTotal: number;
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  freshness: Freshness | null;
  alerts: HudAlert[];
  banners: FeedBanner[];
  onSelectVehicle: (vehicleId: string) => void;
  overlay: OverlayVisibility;
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
  onDismissAlert: (id: string) => void;
  onToggle: (key: keyof OverlayVisibility) => void;
  onRecenter: () => void;
}

export function DesktopHud(props: DesktopHudProps) {
  return (
    <>
      <DesktopPanel
        routes={props.routes}
        selectedRouteIds={props.selectedRouteIds}
        vehicleCounts={props.vehicleCounts}
        vehicleTotal={props.vehicleTotal}
        vehicles={props.vehicles}
        selectedVehicleId={props.selectedVehicleId}
        alerts={props.alerts}
        banners={props.banners}
        onSelectVehicle={props.onSelectVehicle}
        onToggleRoute={props.onToggleRoute}
        onClearRoutes={props.onClearRoutes}
        onDismissAlert={props.onDismissAlert}
      />
      <DesktopPillBar
        freshness={props.freshness}
        alertCount={props.alerts.length}
        alertsOpen={props.overlay.alerts}
        layersOpen={props.overlay.layers}
        nearActive={props.overlay.nearby}
        onToggleNear={() => props.onToggle("nearby")}
        onToggleAlerts={() => props.onToggle("alerts")}
        onToggleLayers={() => props.onToggle("layers")}
        onRecenter={props.onRecenter}
      />
    </>
  );
}
