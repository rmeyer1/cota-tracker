import { Search, X } from "lucide-react";
import type { SearchGroups } from "@/domain/search";
import { SearchResults, type SearchSelection } from "./SearchResults";

interface SearchBoxProps {
  query: string;
  groups: SearchGroups | null;
  inputRef: { current: HTMLInputElement | null };
  onQueryChange: (value: string) => void;
  onPick: (selection: SearchSelection) => void;
}

/** Global instant search field; press "/" anywhere to focus it. */
export function SearchBox({ query, groups, inputRef, onQueryChange, onPick }: SearchBoxProps) {
  const open = query.trim().length > 0;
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
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search routes, stops, places  /"
          aria-label="Search routes, stops and places"
          className="hud-input"
          data-testid="global-search"
        />
        {open && (
          <button
            type="button"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 hud-icon-btn !h-6 !min-w-6"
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
          onPick={(selection) => {
            onPick(selection);
            onQueryChange("");
          }}
        />
      )}
    </div>
  );
}
