const DEFAULT_ROUTE_COLOR = "2563eb";

export function normalizeRouteColor(
  color: string | null | undefined,
  fallback = DEFAULT_ROUTE_COLOR
): string {
  const raw = (color || fallback).trim().replace(/^#/, "");
  return `#${raw || fallback}`;
}
