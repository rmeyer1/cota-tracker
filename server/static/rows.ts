import { parseCsv } from "../gtfs-csv";
import type { DirectionId } from "../../shared/contract";

export interface ShapePointRow {
  shapeId: string;
  lat: number;
  lon: number;
  sequence: number;
  distTraveled: number | null;
}

export interface TripRow {
  tripId: string;
  routeId: string;
  shapeId: string | null;
  directionId: DirectionId;
  headsign: string | null;
}

function parseDirection(value: string | undefined): DirectionId {
  if (value === "0") return 0;
  if (value === "1") return 1;
  return null;
}

function parseOptionalNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalText(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

export function parseShapeRows(csv: string): ShapePointRow[] {
  const rows: ShapePointRow[] = [];
  for (const raw of parseCsv(csv)) {
    const shapeId = raw.shape_id?.trim();
    const lat = Number(raw.shape_pt_lat);
    const lon = Number(raw.shape_pt_lon);
    const sequence = Number(raw.shape_pt_sequence);
    if (!shapeId || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(sequence)) {
      continue;
    }
    rows.push({
      shapeId,
      lat,
      lon,
      sequence,
      distTraveled: parseOptionalNumber(raw.shape_dist_traveled),
    });
  }
  return rows;
}

export function parseTripRows(csv: string): TripRow[] {
  const rows: TripRow[] = [];
  for (const raw of parseCsv(csv)) {
    const tripId = raw.trip_id?.trim();
    const routeId = raw.route_id?.trim();
    if (!tripId || !routeId) continue;
    rows.push({
      tripId,
      routeId,
      shapeId: parseOptionalText(raw.shape_id),
      directionId: parseDirection(raw.direction_id?.trim()),
      headsign: parseOptionalText(raw.trip_headsign),
    });
  }
  return rows;
}

export interface StaticFeedDates {
  feedStartDate: string | null;
  feedEndDate: string | null;
}

export function parseFeedVersion(csv: string): string | null {
  const rows = parseCsv(csv);
  if (rows.length === 0) return null;
  return parseOptionalText(rows[0].feed_version);
}

export function parseFeedDates(csv: string): StaticFeedDates {
  const rows = parseCsv(csv);
  if (rows.length === 0) return { feedStartDate: null, feedEndDate: null };
  return {
    feedStartDate: parseOptionalText(rows[0].feed_start_date),
    feedEndDate: parseOptionalText(rows[0].feed_end_date),
  };
}
