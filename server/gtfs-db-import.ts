import * as fs from "node:fs";
import * as path from "node:path";
import { parseCsv } from "./gtfs-csv";
import { storage, type IStorage } from "./storage";

const CHUNK_SIZE = 5000;

function readCsv(dir: string, file: string): Record<string, string>[] {
  const full = path.join(dir, file);
  return fs.existsSync(full) ? parseCsv(fs.readFileSync(full, "utf-8")) : [];
}

async function insertChunked<T>(items: T[], insert: (chunk: T[]) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    await insert(items.slice(i, i + CHUNK_SIZE));
  }
}

async function importRoutes(dir: string, store: IStorage): Promise<void> {
  const rows = readCsv(dir, "routes.txt");
  if (rows.length === 0) return;
  await store.bulkInsertRoutes(rows.map((r) => ({
    routeId: r.route_id,
    routeShortName: r.route_short_name || r.route_id,
    routeLongName: r.route_long_name || "",
    routeColor: r.route_color || null,
    routeTextColor: r.route_text_color || null,
    routeType: r.route_type ? parseInt(r.route_type) : null,
  })));
  console.log(`[GTFS] Loaded ${rows.length} routes`);
}

async function importStops(dir: string, store: IStorage): Promise<void> {
  const rows = readCsv(dir, "stops.txt").filter((s) => s.stop_lat && s.stop_lon);
  if (rows.length === 0) return;
  await store.bulkInsertStops(rows.map((s) => ({
    stopId: s.stop_id,
    stopName: s.stop_name || "Unknown Stop",
    stopLat: parseFloat(s.stop_lat),
    stopLon: parseFloat(s.stop_lon),
    stopCode: s.stop_code || null,
  })));
  console.log(`[GTFS] Loaded ${rows.length} stops`);
}

async function importTrips(dir: string, store: IStorage): Promise<void> {
  const rows = readCsv(dir, "trips.txt");
  if (rows.length === 0) return;
  await store.bulkInsertTrips(rows.map((t) => ({
    tripId: t.trip_id,
    routeId: t.route_id,
    serviceId: t.service_id,
    tripHeadsign: t.trip_headsign || null,
    directionId: t.direction_id ? parseInt(t.direction_id) : null,
    shapeId: t.shape_id || null,
  })));
  console.log(`[GTFS] Loaded ${rows.length} trips`);
}

async function importShapes(dir: string, store: IStorage): Promise<void> {
  const rows = readCsv(dir, "shapes.txt");
  if (rows.length === 0) return;
  const shapeData = rows.map((s) => ({
    shapeId: s.shape_id,
    shapePtLat: parseFloat(s.shape_pt_lat),
    shapePtLon: parseFloat(s.shape_pt_lon),
    shapePtSequence: parseInt(s.shape_pt_sequence),
  }));
  await insertChunked(shapeData, (chunk) => store.bulkInsertShapes(chunk));
  console.log(`[GTFS] Loaded ${shapeData.length} shape points`);
}

async function importStopTimes(dir: string, store: IStorage): Promise<void> {
  const rows = readCsv(dir, "stop_times.txt");
  if (rows.length === 0) return;
  const stData = rows.map((st) => ({
    tripId: st.trip_id,
    stopId: st.stop_id,
    arrivalTime: st.arrival_time || "",
    departureTime: st.departure_time || "",
    stopSequence: parseInt(st.stop_sequence) || 0,
  }));
  await insertChunked(stData, (chunk) => store.bulkInsertStopTimes(chunk));
  console.log(`[GTFS] Loaded ${stData.length} stop times`);
}

async function importCalendar(dir: string, store: IStorage): Promise<void> {
  const rows = readCsv(dir, "calendar.txt");
  if (rows.length === 0) return;
  const calData = rows.map((c) => ({
    serviceId: c.service_id,
    monday: parseInt(c.monday) || 0,
    tuesday: parseInt(c.tuesday) || 0,
    wednesday: parseInt(c.wednesday) || 0,
    thursday: parseInt(c.thursday) || 0,
    friday: parseInt(c.friday) || 0,
    saturday: parseInt(c.saturday) || 0,
    sunday: parseInt(c.sunday) || 0,
    startDate: c.start_date,
    endDate: c.end_date,
  }));
  await store.bulkInsertCalendar(calData);
  console.log(`[GTFS] Loaded ${calData.length} calendar entries`);
}

/** Clears the DB and imports every static GTFS table from extracted text files. */
export async function importGtfsDirIntoStorage(
  dir: string,
  store: IStorage = storage,
): Promise<void> {
  await store.clearAll();
  await importRoutes(dir, store);
  await importStops(dir, store);
  await importTrips(dir, store);
  await importShapes(dir, store);
  await importStopTimes(dir, store);
  await importCalendar(dir, store);
  console.log("[GTFS] Static data import complete!");
}
