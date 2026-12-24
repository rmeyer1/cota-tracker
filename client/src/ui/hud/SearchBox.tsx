import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { SearchGroups } from "@/domain/search";
import { flattenSearchGroups, moveSearchIndex, type SearchSelection } from "@/domain/searchNav";
import { SearchResults } from "./SearchResults";

interface SearchBoxProps {
  query: string;
  groups: SearchGroups | null;
  inputRef: { current: HTMLInputElement | null };
  onQueryChange: (value: string) => void;
  onPick: (selection: SearchSelection) => void;
}

/** Global instant search field; press "/" anywhere to focus, arrows to move, Enter to pick. */
export function SearchBox({ query, groups, inputRef, onQueryChange, onPick }: SearchBoxProps) {
  const open = query.trim().length > 0;
  const items = useMemo(() => flattenSearchGroups(groups), [groups]);
  const [activeIndex, setActiveIndex] = useState(0);
  const active = items.length === 0 ? -1 : Math.min(activeIndex, items.length - 1);
  const activeId = active >= 0 ? items[active].id : undefined;

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const pick = (selection: SearchSelection) => {
    onPick(selection);
    onQueryChange("");
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex(moveSearchIndex(active, event.key === "ArrowDown" ? 1 : -1, items.length));
      return;
    }
    if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      pick(items[active].selection);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (query.length > 0) onQueryChange("");
      else inputRef.current?.blur();
    }
  };

  return (
    <div className="flex flex-col gap-2 min-h-0" data-testid="search-box">
      <div className="relative shrink-0">
        <Search
          className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 hud-faint"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls="search-results-list"
          aria-autocomplete="list"
          aria-activedescendant={open ? activeId : undefined}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search routes, stops, places  /"
          aria-label="Search routes, stops and places"
          className="hud-input"
          data-testid="global-search"
        />
        {open && (
          <button
            type="button"
            className="hud-icon-btn hud-touch absolute right-1.5 top-1/2 -translate-y-1/2"
            onClick={() => onQueryChange("")}
            aria-label="Clear search"
            data-testid="search-clear"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <SearchResults
          groups={groups}
          items={items}
          activeId={activeId}
          onPick={pick}
        />
      )}
    </div>
  );
}
