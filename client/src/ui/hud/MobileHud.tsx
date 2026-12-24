import type { SheetDetent, SheetMetrics } from "@/domain/detents";
import type { Freshness } from "@/domain/freshness";
import type { FeedBanner } from "@/domain/feedStatus";
import type { VehicleListRow } from "@/domain/vehicleList";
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
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  alerts: HudAlert[];
  banners: FeedBanner[];
  location: { latitude: number; longitude: number } | null;
  onSelectVehicle: (vehicleId: string) => void;
  onSelectStop: (stop: { stopId: string; stopName: string }) => void;
  onToggleLayers: () => void;
  onDetentChange: (detent: SheetDetent) => void;
  onTabChange: (tab: MobileTab) => void;
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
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
        selectedRouteIds={props.selectedRouteIds}
        vehicleCounts={props.vehicleCounts}
        vehicles={props.vehicles}
        selectedVehicleId={props.selectedVehicleId}
        alerts={props.alerts}
        banners={props.banners}
        onSelectVehicle={props.onSelectVehicle}
        onSelectStop={props.onSelectStop}
        onToggleRoute={props.onToggleRoute}
        onClearRoutes={props.onClearRoutes}
        onDismissAlert={props.onDismissAlert}
        location={props.location}
      />
    </>
  );
}
