export type MobileTab = "near" | "routes" | "alerts";

interface TabBarProps {
  activeTab: MobileTab;
  alertCount: number;
  onTabChange: (tab: MobileTab) => void;
}

const TABS: { id: MobileTab; label: string }[] = [
  { id: "near", label: "Near me" },
  { id: "routes", label: "Routes" },
  { id: "alerts", label: "Alerts" },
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
          className="hud-tab hud-focus hud-tnum inline-flex items-center justify-center gap-1"
          aria-selected={activeTab === tab.id}
          onClick={() => onTabChange(tab.id)}
          data-testid={`sheet-tab-${tab.id}`}
        >
          {tab.label}
          {tab.id === "alerts" && alertCount > 0 && (
            <span className="opacity-75">{alertCount}</span>
          )}
        </button>
      ))}
    </div>
  );
}
