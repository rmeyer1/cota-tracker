import type { SheetDetent, SheetMetrics } from "@/domain/detents";
import type { HudAlert, HudRoute } from "./types";
import { useSheetDrag } from "./useSheetDrag";
import { MobileSheetBody } from "./MobileSheetBody";
import type { MobileTab } from "./MobileTabBar";

interface MobileSheetProps {
  detent: SheetDetent;
  onDetentChange: (detent: SheetDetent) => void;
  metrics: SheetMetrics;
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
      aria-label="Nearby transit sheet"
    >
      <div
        className="hud-sheet-drag shrink-0"
        role="button"
        tabIndex={0}
        aria-label="Resize sheet"
        aria-valuetext={props.detent}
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
        selectedRouteId={props.selectedRouteId}
        vehicleCounts={props.vehicleCounts}
        alerts={props.alerts}
        onSelectRoute={props.onSelectRoute}
        onDismissAlert={props.onDismissAlert}
        location={props.location}
      />
    </section>
  );
}
