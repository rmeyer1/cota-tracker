import { parseCsv } from "../gtfs-csv";

/** A routes.txt row with the same field names and null handling as /api/routes. */
export interface RouteCatalogRow {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
  routeTextColor: string | null;
  routeType: number | null;
}

export type RoutesCatalog = Record<string, RouteCatalogRow>;

function parseRouteType(value: string | undefined): number | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalText(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** Parses routes.txt rows in file order, skipping rows without a route_id. */
export function parseRouteRows(csv: string): RouteCatalogRow[] {
  const rows: RouteCatalogRow[] = [];
  for (const raw of parseCsv(csv)) {
    const routeId = raw.route_id?.trim();
    if (!routeId) continue;
    rows.push({
      routeId,
      routeShortName: raw.route_short_name?.trim() || routeId,
      routeLongName: raw.route_long_name?.trim() || "",
      routeColor: parseOptionalText(raw.route_color),
      routeTextColor: parseOptionalText(raw.route_text_color),
      routeType: parseRouteType(raw.route_type),
    });
  }
  return rows;
}

/** Builds a routeId-keyed catalog; later duplicate rows override earlier ones. */
export function buildRoutesCatalog(rows: RouteCatalogRow[]): RoutesCatalog {
  const byId = new Map<string, RouteCatalogRow>();
  for (const row of rows) byId.set(row.routeId, row);
  const catalog: RoutesCatalog = {};
  for (const routeId of [...byId.keys()].sort()) {
    catalog[routeId] = byId.get(routeId)!;
  }
  return catalog;
}

/** Parses routes.txt into the snapshot routes catalog keyed by routeId. */
export function parseRoutesCatalog(csv: string): RoutesCatalog {
  return buildRoutesCatalog(parseRouteRows(csv));
}
