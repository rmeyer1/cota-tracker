import type { Freshness } from "@/domain/freshness";
import type { HudAlert, HudRoute } from "./types";
import { DesktopPanel } from "./DesktopPanel";
import { DesktopPillBar } from "./DesktopPillBar";
import type { OverlayVisibility } from "./HudOverlays";

interface DesktopHudProps {
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicleTotal: number;
  freshness: Freshness | null;
  alerts: HudAlert[];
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
        alerts={props.alerts}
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
