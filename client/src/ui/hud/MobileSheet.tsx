import type { SheetDetent, SheetMetrics } from "@/domain/detents";
import type { FeedBanner } from "@/domain/feedStatus";
import type { VehicleListRow } from "@/domain/vehicleList";
import type { HudAlert, HudRoute } from "./types";
import { useSheetDrag } from "./useSheetDrag";
import { MobileSheetBody } from "./MobileSheetBody";
import type { MobileTab } from "./MobileTabBar";

function detentIndex(detent: SheetDetent): number {
  if (detent === "full") return 2;
  return detent === "mid" ? 1 : 0;
}

interface MobileSheetProps {
  detent: SheetDetent;
  onDetentChange: (detent: SheetDetent) => void;
  metrics: SheetMetrics;
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  alerts: HudAlert[];
  banners: FeedBanner[];
  onSelectVehicle: (vehicleId: string) => void;
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
  onDismissAlert: (id: string) => void;
  onSelectStop: (stop: { stopId: string; stopName: string }) => void;
  location: { latitude: number; longitude: number } | null;
}

/** 3-detent bottom sheet: 148 px peek / 52% mid / full, with velocity snap. */
export function MobileSheet(props: MobileSheetProps) {
  const { height, dragging, handleProps } = useSheetDrag({
    detent: props.detent,
    onDetentChange: props.onDetentChange,
    metrics: props.metrics,
  });

  return (
    <section
      className="md:hidden fixed inset-x-0 bottom-0 z-[1000] flex flex-col hud-glass hud-sheet"
      style={{
        height: `${height}px`,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderBottomWidth: 0,
        paddingBottom: "calc(var(--space-4) + var(--safe-bottom))",
        boxSizing: "border-box",
        transition: dragging ? "none" : undefined,
      }}
      data-testid="mobile-sheet"
      data-detent={props.detent}
      data-dragging={dragging}
      aria-label="Transit sheet"
      role="region"
    >
      <div
        className="hud-sheet-drag shrink-0"
        role="slider"
        tabIndex={0}
        aria-label="Resize sheet"
        aria-valuemin={0}
        aria-valuemax={2}
        aria-valuenow={detentIndex(props.detent)}
        aria-valuetext={props.detent}
        aria-orientation="vertical"
        data-testid="sheet-handle"
        {...handleProps}
      >
        <div className="hud-sheet-handle-zone">
          <span className="hud-sheet-grip" aria-hidden="true" />
        </div>
      </div>
      <MobileSheetBody
        activeTab={props.activeTab}
        onTabChange={props.onTabChange}
        routes={props.routes}
        selectedRouteIds={props.selectedRouteIds}
        vehicleCounts={props.vehicleCounts}
        vehicles={props.vehicles}
        selectedVehicleId={props.selectedVehicleId}
        alerts={props.alerts}
        banners={props.banners}
        onSelectVehicle={props.onSelectVehicle}
        onToggleRoute={props.onToggleRoute}
        onClearRoutes={props.onClearRoutes}
        onDismissAlert={props.onDismissAlert}
        onSelectStop={props.onSelectStop}
        location={props.location}
      />
    </section>
  );
}
