import {
  etaResponseV2Schema,
  tripUpdatesFeedV2Schema,
  type EtaResponseV2,
  type TripUpdatesFeedV2,
} from "@shared/contract";
import { apiUrl } from "@/lib/queryClient";

export interface TripUpdatesQuery {
  routeId?: string | null;
  tripId?: string | null;
}

export interface V2FetchOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export class RealtimeV2Error extends Error {}

async function getJson(url: string, options: V2FetchOptions): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const response = await fetchImpl(url, options.signal ? { signal: options.signal } : undefined);
  if (!response.ok) throw new RealtimeV2Error(`GET ${url} failed with ${response.status}`);
  return response.json();
}

function queryString(query: TripUpdatesQuery): string {
  const params = new URLSearchParams();
  if (query.routeId) params.set("routeId", query.routeId);
  if (query.tripId) params.set("tripId", query.tripId);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** Fetches the v2 TripUpdates feed (optionally narrowed to one route or trip). */
export async function fetchTripUpdatesFeed(
  query: TripUpdatesQuery = {},
  options: V2FetchOptions = {}
): Promise<TripUpdatesFeedV2> {
  const payload = await getJson(apiUrl(`/api/v2/trip-updates${queryString(query)}`), options);
  return tripUpdatesFeedV2Schema.parse(payload);
}

/** Fetches stop ETAs computed by the server from real TripUpdates predictions. */
export async function fetchStopEtasV2(
  stopId: string,
  options: V2FetchOptions = {}
): Promise<EtaResponseV2> {
  const url = apiUrl(`/api/v2/eta?stopId=${encodeURIComponent(stopId)}`);
  const payload = await getJson(url, options);
  return etaResponseV2Schema.parse(payload);
}
