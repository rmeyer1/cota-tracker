import { useEffect, useMemo, useState } from "react";
import { searchAll, type SearchGroups } from "@/domain/search";
import type { SearchStopSource } from "@/domain/search";
import type { Route } from "./useTrackerData";

const MIN_QUERY_LENGTH = 1;

function toRouteSources(routes: Route[]) {
  return routes.map((route) => ({
    routeId: route.routeId,
    routeShortName: route.routeShortName,
    routeLongName: route.routeLongName,
    routeColor: route.routeColor,
  }));
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

/** "/" focuses the global search input; Escape clears and blurs it. */
export function useSearchHotkey(inputRef: { current: HTMLInputElement | null }): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "/" && !isEditable(event.target) && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (event.key === "Escape" && document.activeElement === inputRef.current) {
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inputRef]);
}

/** Instant grouped search over routes, stops and places. */
export function useSearchBox(
  routes: Route[],
  stops: readonly SearchStopSource[]
): { query: string; setQuery: (value: string) => void; groups: SearchGroups | null } {
  const [query, setQuery] = useState("");
  const routeSources = useMemo(() => toRouteSources(routes), [routes]);
  const groups = useMemo(() => {
    if (query.trim().length < MIN_QUERY_LENGTH) return null;
    return searchAll(query, { routes: routeSources, stops });
  }, [query, routeSources, stops]);
  return { query, setQuery, groups };
}
