import type { ReactNode } from "react";
import { MapPin } from "lucide-react";
import { countSearchGroup, type SearchGroups, type SearchStopHit } from "@/domain/search";
import type { SearchNavItem, SearchSelection } from "@/domain/searchNav";
import { RouteBadge } from "./RouteBadge";

export type { SearchSelection };

interface SearchResultsProps {
  groups: SearchGroups | null;
  items: SearchNavItem[];
  activeId: string | undefined;
  onPick: (selection: SearchSelection) => void;
}

/** Grouped instant search results: routes, then stops, then places. */
export function SearchResults({ groups, items, activeId, onPick }: SearchResultsProps) {
  if (!groups) return null;
  if (groups.total === 0) {
    return (
      <p className="hud-text-11 hud-muted py-2" data-testid="search-empty">
        No matches.
      </p>
    );
  }
  if (items.length === 0) return null;
  return (
    <div
      id="search-results-list"
      role="listbox"
      aria-label="Search results"
      className="min-h-0 flex-1 overflow-y-auto hud-scroll pr-1 space-y-3 max-h-[min(60dvh,360px)]"
      data-testid="search-results"
    >
      <SearchGroup title={countSearchGroup("routes")} count={groups.routes.length}>
        {groups.routes.map((hit) => (
          <OptionRow
            key={hit.routeId}
            id={`search-route-${hit.routeId}`}
            active={activeId === `search-route-${hit.routeId}`}
            onPick={() => onPick({ kind: "route", routeId: hit.routeId })}
            testId={`search-route-${hit.routeId}`}
          >
            <RouteBadge label={hit.routeShortName} color={hit.routeColor} size="sm" />
            <span className="truncate">{hit.routeLongName}</span>
          </OptionRow>
        ))}
      </SearchGroup>
      <SearchGroup title={countSearchGroup("stops")} count={groups.stops.length}>
        {groups.stops.map((hit) => (
          <StopHitOption key={hit.stopId} hit={hit} activeId={activeId} onPick={onPick} />
        ))}
      </SearchGroup>
      <SearchGroup title={countSearchGroup("places")} count={groups.places.length}>
        {groups.places.map((hit) => (
          <OptionRow
            key={hit.id}
            id={`search-place-${hit.id}`}
            active={activeId === `search-place-${hit.id}`}
            onPick={() => onPick({ kind: "place", name: hit.name, lat: hit.lat, lon: hit.lon })}
            testId={`search-place-${hit.id}`}
          >
            <MapPin className="h-3 w-3 hud-accent shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{hit.name}</span>
            <span className="hud-chip shrink-0">{hit.category}</span>
          </OptionRow>
        ))}
      </SearchGroup>
    </div>
  );
}

function OptionRow({
  id,
  active,
  onPick,
  testId,
  children,
}: {
  id: string;
  active: boolean;
  onPick: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      tabIndex={-1}
      onClick={onPick}
      data-testid={testId}
      className={`hud-focus hud-touch flex w-full cursor-pointer items-center gap-2 rounded-[var(--r-sm)] p-1.5 hud-text-12 text-left ${
        active ? "hud-row-hover" : "hud-row"
      }`}
    >
      {children}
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

function StopHitOption({
  hit,
  activeId,
  onPick,
}: {
  hit: SearchStopHit;
  activeId: string | undefined;
  onPick: (selection: SearchSelection) => void;
}) {
  const id = `search-stop-${hit.stopId}`;
  return (
    <OptionRow
      id={id}
      active={activeId === id}
      testId={id}
      onPick={() =>
        onPick({
          kind: "stop",
          stopId: hit.stopId,
          stopName: hit.stopName,
          lat: hit.lat,
          lon: hit.lon,
        })
      }
    >
      <span className="h-2 w-2 rounded-full shrink-0" style={{ background: "var(--hud-accent)" }} />
      <span className="min-w-0 flex-1 truncate">{hit.stopName}</span>
      <span className="hud-text-10 hud-muted hud-tnum shrink-0">Stop {hit.stopId}</span>
    </OptionRow>
  );
}
