import { contrastRatio, normalizeHexColor, relativeLuminance } from "./contrast";

const LIGHT_MIX_TARGET = "ffffff";
const DARK_MIX_TARGET = "000000";
const MIN_GRAPHIC_CONTRAST = 3;
const SEARCH_STEPS = 20;

function mixHex(from: string, to: string, amount: number): string {
  const channels = [0, 2, 4].map((offset) => {
    const a = parseInt(from.slice(offset, offset + 2), 16);
    const b = parseInt(to.slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * amount)
      .toString(16)
      .padStart(2, "0");
  });
  return channels.join("");
}

/**
 * Returns a route color that keeps at least 3:1 contrast against the supplied
 * basemap surface, mixing toward white or black only when the raw color fails.
 */
export function ensureRouteContrast(
  rawColor: string | null | undefined,
  backgroundHex: string,
  fallbackHex = "2563eb"
): string {
  const fallback = normalizeHexColor(fallbackHex) ?? "2563eb";
  const base = normalizeHexColor(rawColor) ?? fallback;
  const background = normalizeHexColor(backgroundHex) ?? "ffffff";
  if (contrastRatio(base, background) >= MIN_GRAPHIC_CONTRAST) return `#${base}`;

  const target = relativeLuminance(background) < 0.5 ? LIGHT_MIX_TARGET : DARK_MIX_TARGET;
  let low = 0;
  let high = 1;
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const mid = (low + high) / 2;
    if (contrastRatio(mixHex(base, target, mid), background) >= MIN_GRAPHIC_CONTRAST) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return `#${mixHex(base, target, high)}`;
}

export function routeContrastRatio(color: string, backgroundHex: string): number {
  return contrastRatio(color, backgroundHex);
}
