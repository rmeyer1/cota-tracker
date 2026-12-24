import type { SheetDetent, SheetMetrics } from "@/domain/detents";
import type { Freshness } from "@/domain/freshness";
import type { HudAlert, HudRoute } from "./types";
import { MobileTopBar } from "./MobileTopBar";
import { MobileSheet } from "./MobileSheet";
import type { MobileTab } from "./MobileTabBar";

interface MobileHudProps {
  freshness: Freshness | null;
  layersOpen: boolean;
  detent: SheetDetent;
  tab: MobileTab;
  metrics: SheetMetrics;
  routes: HudRoute[];
  selectedRouteId: string | null;
  vehicleCounts: Record<string, number>;
  alerts: HudAlert[];
  location: { latitude: number; longitude: number } | null;
  onToggleLayers: () => void;
  onDetentChange: (detent: SheetDetent) => void;
  onTabChange: (tab: MobileTab) => void;
  onSelectRoute: (routeId: string | null) => void;
  onDismissAlert: (id: string) => void;
}

export function MobileHud(props: MobileHudProps) {
  return (
    <>
      <MobileTopBar
        freshness={props.freshness}
        layersOpen={props.layersOpen}
        onToggleLayers={props.onToggleLayers}
      />
      <MobileSheet
        detent={props.detent}
        onDetentChange={props.onDetentChange}
        metrics={props.metrics}
        activeTab={props.tab}
        onTabChange={props.onTabChange}
        routes={props.routes}
        selectedRouteId={props.selectedRouteId}
        vehicleCounts={props.vehicleCounts}
        alerts={props.alerts}
        onSelectRoute={props.onSelectRoute}
        onDismissAlert={props.onDismissAlert}
        location={props.location}
      />
    </>
  );
}
