import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import { countSearchGroup, type SearchGroups, type SearchStopHit } from "@/domain/search";
import { RouteBadge } from "./RouteBadge";

export type SearchSelection =
  | { kind: "route"; routeId: string }
  | { kind: "stop"; stopId: string; stopName: string; lat: number; lon: number }
  | { kind: "place"; name: string; lat: number; lon: number };

interface SearchResultsProps {
  groups: SearchGroups | null;
  onPick: (selection: SearchSelection) => void;
}

/** Grouped instant search results: routes, then stops, then places. */
export function SearchResults({ groups, onPick }: SearchResultsProps) {
  if (!groups) return null;
  if (groups.total === 0) {
    return (
      <p className="hud-text-11 hud-muted py-2" data-testid="search-empty">
        No matches.
      </p>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1 space-y-3" data-testid="search-results">
      <SearchGroup title={countSearchGroup("routes")} count={groups.routes.length}>
        {groups.routes.map((hit) => (
          <button
            key={hit.routeId}
            type="button"
            className="hud-focus flex w-full items-center gap-2 rounded-[var(--r-sm)] p-1.5 hud-row hud-row-hover hud-text-12 text-left"
            onClick={() => onPick({ kind: "route", routeId: hit.routeId })}
            data-testid={`search-route-${hit.routeId}`}
          >
            <RouteBadge label={hit.routeShortName} color={hit.routeColor} size="sm" />
            <span className="truncate">{hit.routeLongName}</span>
          </button>
        ))}
      </SearchGroup>
      <SearchGroup title={countSearchGroup("stops")} count={groups.stops.length}>
        {groups.stops.map((hit) => (
          <StopHitButton key={hit.stopId} hit={hit} onPick={onPick} />
        ))}
      </SearchGroup>
      <SearchGroup title={countSearchGroup("places")} count={groups.places.length}>
        {groups.places.map((hit) => (
          <button
            key={hit.id}
            type="button"
            className="hud-focus flex w-full items-center gap-2 rounded-[var(--r-sm)] p-1.5 hud-row hud-row-hover hud-text-12 text-left"
            onClick={() => onPick({ kind: "place", name: hit.name, lat: hit.lat, lon: hit.lon })}
            data-testid={`search-place-${hit.id}`}
          >
            <MapPin className="h-3 w-3 hud-accent shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{hit.name}</span>
            <span className="hud-chip shrink-0">{hit.category}</span>
          </button>
        ))}
      </SearchGroup>
    </div>
  );
}

function SearchGroup({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <section>
      <h3 className="hud-text-10 hud-muted font-semibold uppercase tracking-[var(--tracking-label)] mb-1">
        {title} ({count})
      </h3>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

function StopHitButton({
  hit,
  onPick,
}: {
  hit: SearchStopHit;
  onPick: (selection: SearchSelection) => void;
}) {
  return (
    <button
      type="button"
      className="hud-focus flex w-full items-center gap-2 rounded-[var(--r-sm)] p-1.5 hud-row hud-row-hover hud-text-12 text-left"
      onClick={() =>
        onPick({
          kind: "stop",
          stopId: hit.stopId,
          stopName: hit.stopName,
          lat: hit.lat,
          lon: hit.lon,
        })
      }
      data-testid={`search-stop-${hit.stopId}`}
    >
      <span className="h-2 w-2 rounded-full shrink-0" style={{ background: "var(--hud-accent)" }} />
      <span className="min-w-0 flex-1 truncate">{hit.stopName}</span>
      <span className="hud-text-10 hud-muted hud-tnum shrink-0">Stop {hit.stopId}</span>
    </button>
  );
}
