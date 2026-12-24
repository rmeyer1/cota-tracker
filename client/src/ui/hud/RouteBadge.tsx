import type { CSSProperties } from "react";
import { normalizeHexColor, pickRouteInk } from "@/domain/contrast";

interface RouteBadgeProps {
  label: string;
  color: string | null | undefined;
  count?: number;
  size?: "sm" | "md";
  selected?: boolean;
}

/** Rounded route-color chip; ink is chosen for ≥ 4.5:1 contrast against the fill. */
export function RouteBadge({
  label,
  color,
  count,
  size = "md",
  selected = false,
}: RouteBadgeProps) {
  const normalized = normalizeHexColor(color);
  const ink = normalized ? pickRouteInk(normalized) : "light";
  const style: CSSProperties = {
    backgroundColor: normalized ? `#${normalized}` : "var(--hud-route-fallback)",
    color: `var(--hud-route-ink-${ink})`,
  };
  const sizing = size === "sm" ? "h-4 px-1.5 hud-text-10" : "h-6 px-2 hud-text-11";

  return (
    <span
      className={`hud-route-badge inline-flex items-center gap-1 font-semibold ${sizing} ${
        selected ? "hud-route-badge-selected" : ""
      }`}
      style={style}
    >
      <span className="hud-tnum">{label}</span>
      {count !== undefined && (
        <span className="hud-tnum opacity-80">{count}</span>
      )}
    </span>
  );
}
