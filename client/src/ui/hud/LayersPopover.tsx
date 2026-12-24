import { X, Video, VideoOff } from "lucide-react";
import type { HudWeather } from "./types";
import { WeatherSummary } from "./WeatherSummary";
import { ThemeToggle } from "./ThemeToggle";

interface LayersPopoverProps {
  open: boolean;
  variant: "desktop" | "mobile";
  weather: HudWeather | null;
  weatherLoading: boolean;
  showCameras: boolean;
  onToggleCameras: () => void;
  showOverview: boolean;
  onToggleOverview: () => void;
  liveMode: boolean;
  onToggleLiveMode: () => void;
  onClose: () => void;
}

/** Weather, cameras (default off) and theme live here instead of the main chrome. */
export function LayersPopover(props: LayersPopoverProps) {
  if (!props.open) return null;
  const position =
    props.variant === "desktop"
      ? "hidden md:block left-1/2 -translate-x-1/2 bottom-[calc(var(--space-5)+var(--hud-pill-h)+var(--safe-bottom))]"
      : "md:hidden hud-topbar-pos mt-[52px]";

  return (
    <section
      className={`fixed z-[1100] w-[264px] p-3 hud-glass-strong hud-popover ${position}`}
      role="dialog"
      aria-label="Layers"
      data-testid="layers-popover"
    >
      <header className="flex items-center justify-between mb-2">
        <h2 className="hud-text-12 font-semibold">Layers</h2>
        <button
          type="button"
          className="hud-icon-btn"
          onClick={props.onClose}
          aria-label="Close layers"
          data-testid="layers-close"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </header>
      <div className="space-y-2">
        <WeatherSummary weather={props.weather} isLoading={props.weatherLoading} />
        <CameraToggle
          showCameras={props.showCameras}
          onToggleCameras={props.onToggleCameras}
        />
        <PlaybackToggle liveMode={props.liveMode} onToggleLiveMode={props.onToggleLiveMode} />
        <OverviewToggle
          showOverview={props.showOverview}
          onToggleOverview={props.onToggleOverview}
        />
        <div className="flex items-center justify-between gap-2 rounded-[var(--r-sm)] p-2 hud-row">
          <span className="hud-text-12">Appearance</span>
          <ThemeToggle showLabel />
        </div>
        <p className="hud-text-10 hud-faint leading-snug">
          Map © OpenStreetMap · CARTO
        </p>
      </div>
    </section>
  );
}

function PlaybackToggle({
  liveMode,
  onToggleLiveMode,
}: {
  liveMode: boolean;
  onToggleLiveMode: () => void;
}) {
  return (
    <button
      type="button"
      className="hud-focus hud-touch flex w-full items-center justify-between gap-2 rounded-[var(--r-sm)] p-2 hud-row hud-row-hover hud-text-12"
      onClick={onToggleLiveMode}
      aria-pressed={liveMode}
      data-testid="live-mode-toggle"
    >
      <span>Playback</span>
      <span className={`hud-chip ${liveMode ? "hud-accent" : ""}`} data-testid="playback-mode">
        {liveMode ? "Live" : "Delayed ~32s"}
      </span>
    </button>
  );
}

function OverviewToggle({
  showOverview,
  onToggleOverview,
}: {
  showOverview: boolean;
  onToggleOverview: () => void;
}) {
  return (
    <button
      type="button"
      className="hud-focus hud-touch flex w-full items-center justify-between gap-2 rounded-[var(--r-sm)] p-2 hud-row hud-row-hover hud-text-12"
      onClick={onToggleOverview}
      aria-pressed={showOverview}
      data-testid="overview-toggle"
    >
      <span>All routes overview</span>
      <span className={`hud-chip ${showOverview ? "hud-accent" : ""}`}>
        {showOverview ? "On" : "Off"}
      </span>
    </button>
  );
}

function CameraToggle({
  showCameras,
  onToggleCameras,
}: {
  showCameras: boolean;
  onToggleCameras: () => void;
}) {
  return (
    <button
      type="button"
      className="hud-focus hud-touch flex w-full items-center justify-between gap-2 rounded-[var(--r-sm)] p-2 hud-row hud-row-hover hud-text-12"
      onClick={onToggleCameras}
      aria-pressed={showCameras}
      data-testid="cameras-toggle"
    >
      <span className="inline-flex items-center gap-2">
        {showCameras ? (
          <Video className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        Traffic cameras
      </span>
      <span className={`hud-chip ${showCameras ? "hud-accent" : ""}`}>
        {showCameras ? "On" : "Off"}
      </span>
    </button>
  );
}
