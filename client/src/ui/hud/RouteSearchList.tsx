import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { filterRoutes, splitByActivity } from "@/domain/routes";
import type { HudRoute } from "./types";
import { RouteGroup } from "./RouteGroup";

interface RouteSearchListProps {
  routes: HudRoute[];
  selectedRouteIds: string[];
  vehicleCounts: Record<string, number>;
  onToggleRoute: (routeId: string) => void;
  onClearRoutes: () => void;
}

export function RouteSearchList(props: RouteSearchListProps) {
  const [query, setQuery] = useState("");
  const { active, inactive } = useMemo(
    () => splitByActivity(filterRoutes(props.routes, query), props.vehicleCounts),
    [props.routes, query, props.vehicleCounts]
  );

  return (
    <div className="flex flex-col gap-2 min-h-0 flex-1" data-testid="route-selector">
      <SearchInput query={query} onQueryChange={setQuery} />
      {props.selectedRouteIds.length > 0 && (
        <button
          type="button"
          className="hud-icon-btn self-start shrink-0"
          onClick={props.onClearRoutes}
          data-testid="clear-route-filter"
        >
          <X className="h-3 w-3" aria-hidden="true" />
          Clear route filter ({props.selectedRouteIds.length})
        </button>
      )}
      <RouteGroups
        active={active}
        inactive={inactive}
        query={query}
        vehicleCounts={props.vehicleCounts}
        selectedRouteIds={props.selectedRouteIds}
        onToggleRoute={props.onToggleRoute}
      />
    </div>
  );
}

interface RouteGroupsProps {
  active: HudRoute[];
  inactive: HudRoute[];
  query: string;
  vehicleCounts: Record<string, number>;
  selectedRouteIds: string[];
  onToggleRoute: (routeId: string) => void;
}

function RouteGroups({ active, inactive, query, ...rest }: RouteGroupsProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1 space-y-3">
      {active.length > 0 && (
        <RouteGroup title={`Active (${active.length})`} routes={active} {...rest} />
      )}
      {inactive.length > 0 && (
        <RouteGroup title={`Not running (${inactive.length})`} routes={inactive} dim {...rest} />
      )}
      {active.length + inactive.length === 0 && (
        <p className="hud-text-11 hud-muted py-3">No routes match “{query}”.</p>
      )}
    </div>
  );
}

function SearchInput({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
}) {
  return (
    <div className="relative shrink-0">
      <Search
        className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 hud-faint"
        aria-hidden="true"
      />
      <input
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Filter routes"
        aria-label="Filter routes"
        className="hud-input"
        data-testid="route-search"
      />
    </div>
  );
}
