import { useCallback, useState } from "react";
import type { SheetDetent, SheetMetrics } from "@/domain/detents";
import { useAlerts } from "@/hooks/useAlerts";
import { useWeather } from "@/hooks/useWeather";
import { useSafeAreaInsets } from "@/hooks/useSafeAreaInsets";
import type { OverlayVisibility } from "./HudOverlays";
import type { MobileTab } from "./MobileTabBar";

export interface HudState extends OverlayVisibility {
  detent: SheetDetent;
  tab: MobileTab;
}

const INITIAL_HUD: HudState = {
  detent: "peek",
  tab: "near",
  alerts: false,
  nearby: false,
  layers: false,
};

export function useHudController(viewportHeight: number) {
  const { alerts, dismiss } = useAlerts();
  const { weather, isLoading: weatherLoading } = useWeather();
  const insets = useSafeAreaInsets();
  const metrics: SheetMetrics = { viewportHeight, safeTop: insets.top, safeBottom: insets.bottom };
  const [state, setState] = useState<HudState>(INITIAL_HUD);
  const update = useCallback(
    (patch: Partial<HudState>) => setState((prev) => ({ ...prev, ...patch })),
    []
  );
  const toggle = useCallback(
    (key: keyof OverlayVisibility) => setState((p) => ({ ...p, [key]: !p[key] })),
    []
  );
  return { alerts, dismiss, weather, weatherLoading, metrics, state, update, toggle };
}
