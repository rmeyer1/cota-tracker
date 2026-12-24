import { useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import type { FeedBanner } from "@/domain/feedStatus";
import type { VehicleListRow } from "@/domain/vehicleList";
import type { HudAlert, HudRoute } from "./types";
import { BrandMark } from "./BrandMark";
import { AlertList } from "./AlertList";
import { FeedBanners } from "./FeedBanners";
import { RouteSearchList } from "./RouteSearchList";
import { VehicleList } from "./VehicleList";

interface DesktopPanelProps {
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  vehicleTotal: number;
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  alerts: HudAlert[];
  banners: FeedBanner[];
  onSelectVehicle: (vehicleId: string) => void;
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
  onDismissAlert: (id: string) => void;
}

type PanelTab = "routes" | "buses" | "alerts";

/** The single 288 px top-left floating glass panel on desktop. */
export function DesktopPanel(props: DesktopPanelProps) {
  const [tab, setTab] = useState<PanelTab>("routes");
  const [alertsOpen, setAlertsOpen] = useState(false);

  return (
    <aside
      className="hidden md:flex fixed z-[1000] hud-panel-pos hud-panel-width p-3 flex-col gap-3 hud-glass hud-panel-max hud-fade-in"
      aria-label="Routes, buses and alerts"
      data-testid="desktop-panel"
    >
      <header className="flex items-start justify-between gap-2 shrink-0">
        <BrandMark />
        <span className="hud-chip shrink-0" data-testid="panel-status">
          Live map
        </span>
      </header>
      <FeedBanners banners={props.banners} />
      <LiveCount total={props.vehicleTotal} routes={props.routes.length} />
      <PanelTabs tab={tab} onTab={setTab} alertCount={props.alerts.length} />
      {tab === "routes" && (
        <RouteSearchList
          routes={props.routes}
          selectedRouteIds={props.selectedRouteIds}
          vehicleCounts={props.vehicleCounts}
          onToggleRoute={props.onToggleRoute}
          onClearRoutes={props.onClearRoutes}
        />
      )}
      {tab === "buses" && (
        <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1">
          <VehicleList
            vehicles={props.vehicles}
            selectedVehicleId={props.selectedVehicleId}
            onSelectVehicle={props.onSelectVehicle}
          />
        </div>
      )}
      {tab === "alerts" && (
        <PanelAlerts
          alerts={props.alerts}
          open={alertsOpen}
          onToggle={() => setAlertsOpen((v) => !v)}
          onDismiss={props.onDismissAlert}
        />
      )}
    </aside>
  );
}

function LiveCount({ total, routes }: { total: number; routes: number }) {
  return (
    <div className="flex items-baseline gap-1.5 shrink-0" data-testid="live-count">
      <span className="hud-text-17 hud-tnum">{total}</span>
      <span className="hud-text-11 hud-muted">buses live</span>
      <span className="hud-text-10 hud-muted hud-tnum ml-auto">{routes} routes</span>
    </div>
  );
}

function PanelTabs({
  tab,
  onTab,
  alertCount,
}: {
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  alertCount: number;
}) {
  return (
    <div
      className="flex gap-1 p-1 rounded-[var(--r-sm)] hud-row shrink-0"
      role="tablist"
      aria-label="Panel sections"
    >
      <TabButton
        active={tab === "routes"}
        onClick={() => onTab("routes")}
        testId="panel-tab-routes"
      >
        Routes
      </TabButton>
      <TabButton
        active={tab === "buses"}
        onClick={() => onTab("buses")}
        testId="panel-tab-buses"
      >
        Buses
      </TabButton>
      <TabButton
        active={tab === "alerts"}
        onClick={() => onTab("alerts")}
        testId="panel-tab-alerts"
      >
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Alerts {alertCount}
      </TabButton>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  testId,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      className="hud-tab hud-focus hud-tnum inline-flex items-center justify-center gap-1"
      aria-selected={active}
      onClick={onClick}
      data-testid={testId}
    >
      {children}
    </button>
  );
}

function PanelAlerts({
  alerts,
  open,
  onToggle,
  onDismiss,
}: {
  alerts: HudAlert[];
  open: boolean;
  onToggle: () => void;
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1">
      <button
        type="button"
        className="hud-focus hud-touch flex w-full items-center justify-between gap-2 rounded-[var(--r-sm)] p-2 hud-row hud-row-hover hud-text-12 mb-2"
        onClick={onToggle}
        aria-expanded={open}
        data-testid="alerts-summary-toggle"
      >
        <span className="inline-flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 hud-warn" aria-hidden="true" />
          <span>
            {alerts.length} active alert{alerts.length === 1 ? "" : "s"}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 hud-muted transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && <AlertList alerts={alerts} onDismiss={onDismiss} />}
    </div>
  );
}
