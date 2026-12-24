import { Bus } from "lucide-react";
import { formatRouteLongName } from "@/domain/routeName";
import type { HudRoute } from "./types";
import { RouteBadge } from "./RouteBadge";

interface RouteGroupProps {
  title: string;
  routes: HudRoute[];
  vehicleCounts: Record<string, number>;
  selectedRouteIds: string[];
  onToggleRoute: (routeId: string) => void;
  dim?: boolean;
}

export function RouteGroup({
  title,
  routes,
  vehicleCounts,
  selectedRouteIds,
  onToggleRoute,
  dim = false,
}: RouteGroupProps) {
  return (
    <section>
      <h3 className="hud-text-10 hud-muted font-semibold uppercase tracking-[var(--tracking-label)] mb-1.5">
        {title}
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {routes.map((route) => (
          <RouteButton
            key={route.routeId}
            route={route}
            count={vehicleCounts[route.routeId] ?? 0}
            selected={selectedRouteIds.includes(route.routeId)}
            onToggleRoute={onToggleRoute}
            dim={dim}
          />
        ))}
      </div>
    </section>
  );
}

function RouteButton({
  route,
  count,
  selected,
  onToggleRoute,
  dim,
}: {
  route: HudRoute;
  count: number;
  selected: boolean;
  onToggleRoute: (routeId: string) => void;
  dim: boolean;
}) {
  const longName = formatRouteLongName(route.routeLongName);
  const label = `${route.routeShortName} ${longName}`;
  return (
    <button
      type="button"
      onClick={() => onToggleRoute(route.routeId)}
      className="hud-focus hud-touch inline-flex items-center gap-1.5 rounded-[var(--r-badge)]"
      aria-pressed={selected}
      aria-label={`Route ${label}, ${count} buses`}
      title={`${label} (${count} buses)`}
      data-testid={`route-btn-${route.routeId}`}
      data-dimmed={dim ? "true" : undefined}
    >
      <RouteBadge
        label={route.routeShortName}
        color={route.routeColor}
        count={dim ? undefined : count}
        selected={selected}
      />
      <span
        className={`hud-text-10 max-w-[104px] truncate ${dim ? "hud-faint" : "hud-muted"}`}
      >
        {longName}
      </span>
      {dim && <Bus className="sr-only" aria-hidden="true" />}
    </button>
  );
}
