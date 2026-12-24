import type { FeedBanner } from "@/domain/feedStatus";
import type { VehicleListRow } from "@/domain/vehicleList";
import type { HudAlert, HudRoute } from "./types";
import { AlertList } from "./AlertList";
import { FeedBanners } from "./FeedBanners";
import { NearbyContent } from "./NearbyContent";
import { RouteSearchList } from "./RouteSearchList";
import { TabBar, type MobileTab } from "./MobileTabBar";
import { VehicleList } from "./VehicleList";

interface MobileSheetBodyProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicleId: string) => void;
  alerts: HudAlert[];
  banners: FeedBanner[];
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
  onDismissAlert: (id: string) => void;
  onSelectStop: (stop: { stopId: string; stopName: string }) => void;
  location: { latitude: number; longitude: number } | null;
}

/** Scrollable sheet content; map gestures pass through wherever the sheet is not. */
export function MobileSheetBody({
  activeTab,
  onTabChange,
  routes,
  selectedRouteIds,
  vehicleCounts,
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  alerts,
  banners,
  onToggleRoute,
  onClearRoutes,
  onDismissAlert,
  onSelectStop,
  location,
}: MobileSheetBodyProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pb-1">
      <FeedBanners banners={banners} />
      <TabBar activeTab={activeTab} onTabChange={onTabChange} alertCount={alerts.length} />
      <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1">
        {activeTab === "near" && (
          <NearbyContent location={location} onSelectStop={onSelectStop} />
        )}
        {activeTab === "routes" && (
          <RouteSearchList
            routes={routes}
            selectedRouteIds={selectedRouteIds}
            vehicleCounts={vehicleCounts}
            onToggleRoute={onToggleRoute}
            onClearRoutes={onClearRoutes}
          />
        )}
        {activeTab === "buses" && (
          <VehicleList
            vehicles={vehicles}
            selectedVehicleId={selectedVehicleId}
            onSelectVehicle={onSelectVehicle}
          />
        )}
        {activeTab === "alerts" && (
          <AlertList alerts={alerts} onDismiss={onDismissAlert} />
        )}
      </div>
    </div>
  );
}
