import type { VehicleDetail } from "./vehicleDetail";

export interface StopSelection {
  stopId: string;
  stopName: string;
}

export interface SelectionAnnouncementInput {
  vehicle: VehicleDetail | null;
  stop: StopSelection | null;
  selectedRouteIds: readonly string[];
  routes: readonly { routeId: string; routeShortName: string }[];
}

function routeLabel(
  routeId: string,
  routes: readonly { routeId: string; routeShortName: string }[]
): string {
  const match = routes.find((route) => route.routeId === routeId);
  if (match?.routeShortName) return match.routeShortName;
  return routeId.replace(/^0+/, "") || routeId;
}

function vehicleText(vehicle: VehicleDetail): string {
  const head = vehicle.headsign ? ` toward ${vehicle.headsign}` : "";
  return `Selected bus ${vehicle.vehicleId} on route ${vehicle.routeBadge}${head}.`;
}

function routesText(
  selectedRouteIds: readonly string[],
  routes: readonly { routeId: string; routeShortName: string }[]
): string {
  if (selectedRouteIds.length === 0) return "";
  if (selectedRouteIds.length === 1) {
    return `Route ${routeLabel(selectedRouteIds[0], routes)} selected.`;
  }
  const labels = selectedRouteIds.map((id) => routeLabel(id, routes)).join(", ");
  return `${selectedRouteIds.length} routes selected: ${labels}.`;
}

/** Screen-reader status line for the current selection; empty when nothing is selected. */
export function selectionAnnouncement(input: SelectionAnnouncementInput): string {
  if (input.vehicle) return vehicleText(input.vehicle);
  if (input.stop) return `Selected stop ${input.stop.stopName}.`;
  return routesText(input.selectedRouteIds, input.routes);
}
