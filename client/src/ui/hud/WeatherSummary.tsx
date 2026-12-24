import { CloudRain, CloudSnow, CloudLightning, Sun, Cloud } from "lucide-react";
import type { HudWeather } from "./types";

interface WeatherSummaryProps {
  weather: HudWeather | null;
  isLoading: boolean;
}

type IconKind = "storm" | "snow" | "rain" | "sun" | "cloud";

const ICON_RULES: [IconKind, string[]][] = [
  ["storm", ["thunder", "lightning"]],
  ["snow", ["snow", "sleet", "ice"]],
  ["rain", ["rain", "shower", "drizzle"]],
];

function iconKind(forecast: string, isDaytime: boolean): IconKind {
  const text = forecast.toLowerCase();
  const match = ICON_RULES.find(([, words]) => words.some((word) => text.includes(word)));
  if (match) return match[0];
  return isDaytime && (text.includes("sunny") || text.includes("clear")) ? "sun" : "cloud";
}

function WeatherIcon({ kind }: { kind: IconKind }) {
  if (kind === "storm") return <CloudLightning className="h-4 w-4" />;
  if (kind === "snow") return <CloudSnow className="h-4 w-4" />;
  if (kind === "rain") return <CloudRain className="h-4 w-4" />;
  if (kind === "sun") return <Sun className="h-4 w-4" />;
  return <Cloud className="h-4 w-4" />;
}

export function WeatherSummary({ weather, isLoading }: WeatherSummaryProps) {
  if (isLoading) {
    return <div className="h-10 rounded-[var(--r-sm)] hud-skeleton" aria-hidden="true" />;
  }
  if (!weather?.current) {
    return <p className="hud-text-11 hud-muted">Weather unavailable</p>;
  }
  const { current, alerts } = weather;
  const severe = alerts.find((a) => a.severity === "Severe" || a.severity === "Extreme");

  return (
    <div className="rounded-[var(--r-sm)] p-2 hud-row" data-testid="weather-summary">
      <div className="flex items-center gap-2">
        <span className="hud-accent" aria-hidden="true">
          <WeatherIcon kind={iconKind(current.shortForecast, current.isDaytime)} />
        </span>
        <span className="hud-text-13 font-semibold hud-tnum">
          {current.temperature}°{current.temperatureUnit}
        </span>
        <span className="hud-text-11 hud-muted truncate">{current.shortForecast}</span>
        {current.precipChance > 20 && (
          <span className="hud-text-10 hud-tnum hud-muted ml-auto">
            {current.precipChance}%
          </span>
        )}
      </div>
      <WeatherAlertLine
        severeEvent={severe?.event}
        severeHeadline={severe?.headline}
        alertCount={alerts.length}
      />
    </div>
  );
}

function WeatherAlertLine({
  severeEvent,
  severeHeadline,
  alertCount,
}: {
  severeEvent?: string;
  severeHeadline?: string;
  alertCount: number;
}) {
  if (severeEvent) {
    return (
      <p className="hud-text-10 hud-danger mt-1 font-semibold truncate" title={severeHeadline}>
        {severeEvent}
      </p>
    );
  }
  if (alertCount === 0) return null;
  return (
    <p className="hud-text-10 hud-warn mt-1 hud-tnum">
      {alertCount} weather alert{alertCount > 1 ? "s" : ""}
    </p>
  );
}
