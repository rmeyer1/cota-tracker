import fs from "node:fs";
import path from "node:path";

export interface ServedStopRow {
  tripId: string;
  stopId: string;
}

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

function columnIndexes(header: string): { trip: number; stop: number } | null {
  const columns = splitCsvLine(header.trim()).map((name) => name.replace(/^\uFEFF/, ""));
  const trip = columns.indexOf("trip_id");
  const stop = columns.indexOf("stop_id");
  if (trip < 0 || stop < 0) return null;
  return { trip, stop };
}

/**
 * Streams stop_times.txt lines and visits each (tripId, stopId) pair without
 * allocating a row object per line, keeping the 360k-row COTA file cheap.
 */
function scanStopTimes(csv: string, visit: (tripId: string, stopId: string) => void): void {
  const lines = csv.split(/\r?\n/);
  if (lines.length < 2) return;
  const indexes = columnIndexes(lines[0]);
  if (!indexes) return;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const values = splitCsvLine(line);
    const tripId = values[indexes.trip] ?? "";
    const stopId = values[indexes.stop] ?? "";
    if (tripId && stopId) visit(tripId, stopId);
  }
}

/** Parses stop_times.txt rows to (tripId, stopId) pairs for stop-serving checks. */
export function parseStopTimeRows(csv: string): ServedStopRow[] {
  const rows: ServedStopRow[] = [];
  scanStopTimes(csv, (tripId, stopId) => rows.push({ tripId, stopId }));
  return rows;
}

/** Groups stop_times rows into a tripId -> unique sorted stopIds index. */
export function buildServedStopIdsByTrip(rows: ServedStopRow[]): Record<string, string[]> {
  const byTrip = new Map<string, Set<string>>();
  for (const row of rows) {
    let stops = byTrip.get(row.tripId);
    if (!stops) {
      stops = new Set();
      byTrip.set(row.tripId, stops);
    }
    stops.add(row.stopId);
  }
  const out: Record<string, string[]> = {};
  for (const [tripId, stops] of byTrip) out[tripId] = [...stops].sort();
  return out;
}

/** Parses stop_times.txt directly into the tripId -> sorted unique stopIds map. */
export function parseServedStopIds(csv: string): Record<string, string[]> {
  const byTrip = new Map<string, Set<string>>();
  scanStopTimes(csv, (tripId, stopId) => {
    let stops = byTrip.get(tripId);
    if (!stops) {
      stops = new Set();
      byTrip.set(tripId, stops);
    }
    stops.add(stopId);
  });
  const out: Record<string, string[]> = {};
  for (const [tripId, stops] of byTrip) out[tripId] = [...stops].sort();
  return out;
}

/** Reads stop_times.txt from a GTFS directory, or null when the file is absent. */
export function loadServedStopIdsByTrip(dir: string): Record<string, string[]> | null {
  const full = path.join(dir, "stop_times.txt");
  if (!fs.existsSync(full)) return null;
  return parseServedStopIds(fs.readFileSync(full, "utf-8"));
}
