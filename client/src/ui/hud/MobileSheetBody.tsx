import type { HudAlert, HudRoute } from "./types";
import { AlertList } from "./AlertList";
import { NearbyContent } from "./NearbyContent";
import { RouteSearchList } from "./RouteSearchList";
import { TabBar, type MobileTab } from "./MobileTabBar";

interface MobileSheetBodyProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  routes: HudRoute[];
  selectedRouteId: string | null;
  vehicleCounts: Record<string, number>;
  alerts: HudAlert[];
  onSelectRoute: (routeId: string | null) => void;
  onDismissAlert: (id: string) => void;
  location: { latitude: number; longitude: number } | null;
}

/** Scrollable sheet content; map gestures pass through wherever the sheet is not. */
export function MobileSheetBody({
  activeTab,
  onTabChange,
  routes,
  selectedRouteId,
  vehicleCounts,
  alerts,
  onSelectRoute,
  onDismissAlert,
  location,
}: MobileSheetBodyProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pb-1">
      <TabBar activeTab={activeTab} onTabChange={onTabChange} alertCount={alerts.length} />
      <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1">
        {activeTab === "near" && <NearbyContent location={location} />}
        {activeTab === "routes" && (
          <RouteSearchList
            routes={routes}
            selectedRouteId={selectedRouteId}
            vehicleCounts={vehicleCounts}
            onSelectRoute={onSelectRoute}
          />
        )}
        {activeTab === "alerts" && (
          <AlertList alerts={alerts} onDismiss={onDismissAlert} />
        )}
      </div>
    </div>
  );
}
