import { Clock, MapPin } from "lucide-react";
import { formatDistance } from "@/lib/utils";
import type { HudNearbyStop, HudNearbyVehicle } from "./types";
import { RouteBadge } from "./RouteBadge";

interface NearbyListProps {
  results: HudNearbyStop[];
  isLoading: boolean;
  error: boolean;
  onSelectStop?: (stop: { stopId: string; stopName: string }) => void;
}

export function NearbyList({ results, isLoading, error, onSelectStop }: NearbyListProps) {
  if (isLoading) return <NearbyLoading />;
  if (error) {
    return (
      <p className="hud-text-12 hud-muted px-1 py-4" data-testid="nearby-error" role="status">
        Unable to load arrival times.
      </p>
    );
  }
  if (results.length === 0) {
    return (
      <p className="hud-text-12 hud-muted px-1 py-4" data-testid="nearby-empty" role="status">
        No nearby stops found. Move the map or zoom out.
      </p>
    );
  }
  return (
    <ul className="space-y-2" data-testid="nearby-panel" aria-label="Nearby stops">
      {results.map((result) => (
        <NearbyStopCard key={result.stop.stopId} result={result} onSelectStop={onSelectStop} />
      ))}
    </ul>
  );
}

function NearbyLoading() {
  return (
    <div className="space-y-2 p-1" data-testid="nearby-loading" aria-busy="true">
      {[0, 1].map((key) => (
        <div key={key} className="h-14 rounded-[var(--r-sm)] hud-skeleton" />
      ))}
    </div>
  );
}

function NearbyStopCard({
  result,
  onSelectStop,
}: {
  result: HudNearbyStop;
  onSelectStop?: (stop: { stopId: string; stopName: string }) => void;
}) {
  const heading = (
    <div className="flex items-start gap-2">
      <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: "var(--hud-accent)" }} />
      <div className="min-w-0 flex-1">
        <p className="hud-text-12 font-semibold truncate">{result.stop.stopName}</p>
        <p className="hud-text-10 hud-muted hud-tnum">
          {formatDistance(result.stop.distanceMeters)} · {result.stop.walkMinutes} min walk
        </p>
      </div>
    </div>
  );
  return (
    <li className="rounded-[var(--r-sm)] p-2.5 hud-row" data-testid={`nearby-stop-${result.stop.stopId}`}>
      {onSelectStop ? (
        <button
          type="button"
          className="hud-focus hud-touch w-full rounded-[var(--r-sm)] text-left"
          onClick={() =>
            onSelectStop({ stopId: result.stop.stopId, stopName: result.stop.stopName })
          }
          data-testid={`nearby-stop-select-${result.stop.stopId}`}
        >
          {heading}
        </button>
      ) : (
        heading
      )}
      <div className="mt-2 space-y-1.5 pl-5">
        {result.vehicles.length === 0 ? (
          <p className="hud-text-11 hud-muted">No buses approaching</p>
        ) : (
          result.vehicles.map((vehicle) => (
            <NearbyVehicleRow key={vehicle.vehicleId} vehicle={vehicle} />
          ))
        )}
      </div>
    </li>
  );
}

function NearbyVehicleRow({ vehicle }: { vehicle: HudNearbyVehicle }) {
  return (
    <div
      className="flex items-center justify-between gap-2"
      data-testid={`nearby-vehicle-${vehicle.vehicleId}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <RouteBadge label={vehicle.routeName} color={vehicle.routeColor} size="sm" />
        <span className="hud-text-10 hud-muted hud-tnum truncate">
          {formatDistance(vehicle.distanceMeters)}
        </span>
      </div>
      <span className="inline-flex items-center gap-1 hud-text-12 font-semibold hud-tnum">
        <Clock className="h-3 w-3 hud-muted" aria-hidden="true" />
        {vehicle.etaMinutes <= 0 ? "Now" : `${vehicle.etaMinutes} min`}
      </span>
    </div>
  );
}
