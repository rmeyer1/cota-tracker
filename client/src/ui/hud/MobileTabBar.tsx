export type MobileTab = "near" | "routes" | "buses" | "alerts";

interface TabBarProps {
  activeTab: MobileTab;
  alertCount: number;
  onTabChange: (tab: MobileTab) => void;
}

const TABS: { id: MobileTab; label: string; short: string }[] = [
  { id: "near", label: "Near me", short: "Near" },
  { id: "routes", label: "Routes", short: "Routes" },
  { id: "buses", label: "Buses", short: "Buses" },
  { id: "alerts", label: "Alerts", short: "Alerts" },
];

export function TabBar({ activeTab, alertCount, onTabChange }: TabBarProps) {
  return (
    <div
      className="flex gap-1 p-1 rounded-[var(--r-sm)] hud-row shrink-0"
      role="tablist"
      aria-label="Sheet sections"
    >
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-label={tab.label}
          className="hud-tab hud-focus hud-tnum inline-flex items-center justify-center gap-1"
          onClick={() => onTabChange(tab.id)}
          data-testid={`sheet-tab-${tab.id}`}
        >
          <span className="hidden min-[360px]:inline">{tab.label}</span>
          <span className="min-[360px]:hidden">{tab.short}</span>
          {tab.id === "alerts" && alertCount > 0 && (
            <span className="opacity-75">{alertCount}</span>
          )}
        </button>
      ))}
    </div>
  );
}
