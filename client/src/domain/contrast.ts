export type RouteInk = "light" | "dark";

const LIGHT_INK_HEX = "ffffff";
const DARK_INK_HEX = "000000";

export function normalizeHexColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return cleaned
      .split("")
      .map((c) => c + c)
      .join("")
      .toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
  return null;
}

function linearChannel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex6: string): number {
  const normalized = normalizeHexColor(hex6) ?? "000000";
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return (
    0.2126 * linearChannel(r) +
    0.7152 * linearChannel(g) +
    0.0722 * linearChannel(b)
  );
}

export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Picks the light or dark token ink with the higher WCAG contrast ratio. */
export function pickRouteInk(backgroundHex: string): RouteInk {
  const background = normalizeHexColor(backgroundHex);
  if (!background) return "light";
  const lightRatio = contrastRatio(background, LIGHT_INK_HEX);
  const darkRatio = contrastRatio(background, DARK_INK_HEX);
  return lightRatio >= darkRatio ? "light" : "dark";
}

export function routeTextContrast(backgroundHex: string): number {
  const background = normalizeHexColor(backgroundHex);
  if (!background) return 1;
  return Math.max(
    contrastRatio(background, LIGHT_INK_HEX),
    contrastRatio(background, DARK_INK_HEX)
  );
}
