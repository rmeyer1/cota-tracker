import type { SearchGroups } from "@/domain/search";
import { SearchBox } from "./SearchBox";
import type { SearchSelection } from "./SearchResults";

interface GlobalSearchProps {
  query: string;
  groups: SearchGroups | null;
  inputRef: { current: HTMLInputElement | null };
  onQueryChange: (value: string) => void;
  onPick: (selection: SearchSelection) => void;
}

/**
 * Single responsive search placement: below the mobile top bar, or beside the
 * 288 px desktop panel. One mounted input keeps "/" focus and ids unique.
 */
export function GlobalSearch(props: GlobalSearchProps) {
  return (
    <div className="fixed z-[1020] left-[calc(var(--space-3)+var(--safe-left))] right-[calc(var(--space-3)+var(--safe-right))] top-[calc(var(--hud-top-h)+var(--space-3)+var(--safe-top))] md:left-[calc(var(--hud-panel-w)+var(--space-5)+var(--safe-left))] md:right-auto md:top-[calc(var(--space-3)+var(--safe-top))] md:w-[340px]">
      <SearchBox {...props} />
    </div>
  );
}
