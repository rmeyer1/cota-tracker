import type { VehicleListRow } from "@/domain/vehicleList";
import { RouteBadge } from "./RouteBadge";

interface VehicleListProps {
  vehicles: VehicleListRow[];
  selectedVehicleId: string | null;
  onSelectVehicle: (vehicleId: string) => void;
}

/** Keyboard-focusable list of live buses; the alternative to WebGL map markers. */
export function VehicleList({ vehicles, selectedVehicleId, onSelectVehicle }: VehicleListProps) {
  if (vehicles.length === 0) {
    return (
      <p className="hud-text-12 hud-muted py-4" data-testid="vehicle-list-empty">
        No buses in the current feed.
      </p>
    );
  }
  return (
    <ul className="space-y-1.5" data-testid="vehicle-list" aria-label="Live buses">
      {vehicles.map((vehicle) => (
        <li key={vehicle.vehicleId}>
          <VehicleRow
            vehicle={vehicle}
            selected={selectedVehicleId === vehicle.vehicleId}
            onSelect={() => onSelectVehicle(vehicle.vehicleId)}
          />
        </li>
      ))}
    </ul>
  );
}

function VehicleRow({
  vehicle,
  selected,
  onSelect,
}: {
  vehicle: VehicleListRow;
  selected: boolean;
  onSelect: () => void;
}) {
  const label = `Bus ${vehicle.vehicleId} on route ${vehicle.routeBadge}${
    vehicle.headsign ? ` toward ${vehicle.headsign}` : ""
  }`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onSelect}
      data-testid={`vehicle-list-item-${vehicle.vehicleId}`}
      className={`hud-focus hud-touch flex w-full items-center gap-2 rounded-[var(--r-sm)] p-2 text-left hud-text-12 hud-row hud-row-hover ${
        selected ? "hud-row-selected" : ""
      }`}
    >
      <RouteBadge label={vehicle.routeBadge} color={vehicle.routeColor} size="sm" />
      <span className="min-w-0 flex-1 truncate">
        {vehicle.headsign ?? `Vehicle ${vehicle.vehicleId}`}
      </span>
      <span className="hud-text-10 hud-muted hud-tnum shrink-0">#{vehicle.vehicleId}</span>
    </button>
  );
}
