import type { HudAlert, HudWeather } from "./types";
import { AlertsDrawer } from "./AlertsDrawer";
import { LayersPopover } from "./LayersPopover";
import { NearbyDrawer } from "./NearbyDrawer";

export interface OverlayVisibility {
  alerts: boolean;
  nearby: boolean;
  layers: boolean;
}

interface HudOverlaysProps {
  state: OverlayVisibility;
  alerts: HudAlert[];
  onDismissAlert: (id: string) => void;
  onClose: (key: keyof OverlayVisibility) => void;
  weather: HudWeather | null;
  weatherLoading: boolean;
  showCameras: boolean;
  onToggleCameras: () => void;
  showOverview: boolean;
  onToggleOverview: () => void;
  liveMode: boolean;
  onToggleLiveMode: () => void;
  location: { latitude: number; longitude: number } | null;
}

/** Desktop drawers and the responsive Layers popover. */
export function HudOverlays(props: HudOverlaysProps) {
  const { state, weather, weatherLoading, showCameras, onToggleCameras } = props;
  const { showOverview, onToggleOverview, liveMode, onToggleLiveMode } = props;
  return (
    <>
      <AlertsDrawer
        open={state.alerts}
        alerts={props.alerts}
        onDismiss={props.onDismissAlert}
        onClose={() => props.onClose("alerts")}
      />
      <NearbyDrawer
        open={state.nearby}
        location={props.location}
        onClose={() => props.onClose("nearby")}
      />
      {(["desktop", "mobile"] as const).map((variant) => (
        <LayersPopover
          key={variant}
          open={state.layers}
          variant={variant}
          weather={weather}
          weatherLoading={weatherLoading}
          showCameras={showCameras}
          onToggleCameras={onToggleCameras}
          showOverview={showOverview}
          onToggleOverview={onToggleOverview}
          liveMode={liveMode}
          onToggleLiveMode={onToggleLiveMode}
          onClose={() => props.onClose("layers")}
        />
      ))}
    </>
  );
}
