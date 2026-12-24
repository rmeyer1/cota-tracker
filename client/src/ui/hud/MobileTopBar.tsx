import { Layers } from "lucide-react";
import type { Freshness } from "@/domain/freshness";
import { BrandMark } from "./BrandMark";
import { FreshnessPill } from "./FreshnessPill";

interface MobileTopBarProps {
  freshness: Freshness | null;
  layersOpen: boolean;
  onToggleLayers: () => void;
}

/** 44 px top pill bar; the only top chrome on mobile. */
export function MobileTopBar({ freshness, layersOpen, onToggleLayers }: MobileTopBarProps) {
  return (
    <header
      className="md:hidden fixed z-[1000] flex items-center justify-between gap-2 px-2 hud-topbar-pos hud-glass hud-glass-pill hud-topbar-height hud-fade-in"
      data-testid="mobile-top-bar"
    >
      <BrandMark compact />
      <span className="hud-tnum min-w-0 truncate" data-testid="mobile-freshness">
        <FreshnessPill freshness={freshness} testId="mobile-freshness-pill" />
      </span>
      <button
        type="button"
        className="hud-icon-btn shrink-0"
        aria-pressed={layersOpen}
        onClick={onToggleLayers}
        aria-label="Layers"
        data-testid="mobile-layers"
      >
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </header>
  );
}
