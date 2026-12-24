import type { SearchGroups } from "@/domain/search";
import { SearchBox } from "./SearchBox";
import type { SearchSelection } from "./SearchResults";

interface SearchOverlayProps {
  query: string;
  groups: SearchGroups | null;
  inputRef: { current: HTMLInputElement | null };
  onQueryChange: (value: string) => void;
  onPick: (selection: SearchSelection) => void;
}

/** Mobile search overlay, tucked below the 44 px top bar. */
export function MobileSearch(props: SearchOverlayProps) {
  return (
    <div className="md:hidden fixed z-[1020] left-[calc(var(--space-3)+var(--safe-left))] right-[calc(var(--space-3)+var(--safe-right))] top-[calc(var(--hud-top-h)+var(--space-3)+var(--safe-top))]">
      <SearchBox {...props} />
    </div>
  );
}

/** Desktop placement that sits beside the 288 px panel instead of under it. */
export function DesktopSearch(props: SearchOverlayProps) {
  return (
    <div className="hidden md:block fixed z-[1020] left-[calc(var(--hud-panel-w)+var(--space-5)+var(--safe-left))] top-[calc(var(--space-3)+var(--safe-top))] w-[340px]">
      <SearchBox {...props} />
    </div>
  );
}
