import { Layers, LocateFixed, TriangleAlert, Navigation } from "lucide-react";
import type { Freshness } from "@/domain/freshness";
import { FreshnessPill } from "./FreshnessPill";

interface DesktopPillBarProps {
  freshness: Freshness | null;
  alertCount: number;
  alertsOpen: boolean;
  layersOpen: boolean;
  nearActive: boolean;
  onToggleNear: () => void;
  onToggleAlerts: () => void;
  onToggleLayers: () => void;
  onRecenter: () => void;
}

/** Centered 40 px floating pill bar; the only bottom chrome on desktop. */
export function DesktopPillBar(props: DesktopPillBarProps) {
  return (
    <nav
      className="hidden md:flex fixed z-[1000] left-1/2 -translate-x-1/2 items-center gap-1 px-1.5 hud-bar-pos hud-glass hud-glass-pill hud-pill-height hud-fade-in"
      aria-label="Map controls"
      data-testid="desktop-pill-bar"
    >
      <NearButton active={props.nearActive} onToggle={props.onToggleNear} />
      <BarDivider />
      <span className="px-2 inline-flex items-center" data-testid="pill-freshness">
        <FreshnessPill freshness={props.freshness} testId="pill-freshness-pill" />
      </span>
      <BarDivider />
      <AlertsButton
        count={props.alertCount}
        active={props.alertsOpen}
        onToggle={props.onToggleAlerts}
      />
      <LayersButton active={props.layersOpen} onToggle={props.onToggleLayers} />
      <RecenterButton onRecenter={props.onRecenter} />
    </nav>
  );
}

function BarDivider() {
  return (
    <span
      className="h-5 w-px mx-1"
      style={{ background: "var(--hud-hair)" }}
      aria-hidden="true"
    />
  );
}

function NearButton({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="hud-icon-btn"
      aria-pressed={active}
      onClick={onToggle}
      data-testid="pill-near-me"
    >
      <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
      Near me
    </button>
  );
}

function AlertsButton({
  count,
  active,
  onToggle,
}: {
  count: number;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="hud-icon-btn"
      aria-pressed={active}
      onClick={onToggle}
      data-testid="pill-alerts"
    >
      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
      Alerts
      <span className="hud-tnum opacity-80">{count}</span>
    </button>
  );
}

function LayersButton({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="hud-icon-btn"
      aria-pressed={active}
      onClick={onToggle}
      data-testid="pill-layers"
    >
      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
      Layers
    </button>
  );
}

function RecenterButton({ onRecenter }: { onRecenter: () => void }) {
  return (
    <button
      type="button"
      className="hud-icon-btn"
      onClick={onRecenter}
      aria-label="Recenter map"
      title="Recenter map"
      data-testid="pill-compass"
    >
      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
