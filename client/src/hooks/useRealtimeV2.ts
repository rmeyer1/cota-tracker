import { useQuery } from "@tanstack/react-query";
import type { EtaResponseV2, TripUpdatesFeedV2 } from "@shared/contract";
import { fetchStopEtasV2, fetchTripUpdatesFeed } from "@/transport/realtimeV2";

const REFETCH_MS = 15000;

function useV2Query<T>(key: unknown[], enabled: boolean, load: () => Promise<T>) {
  const query = useQuery<T>({
    queryKey: key,
    enabled,
    refetchInterval: REFETCH_MS,
    retry: false,
    queryFn: load,
  });
  return { data: query.data ?? null, isLoading: query.isLoading, failed: query.isError };
}

/** TripUpdates feeding one trip's NEXT STOPS timeline. */
export function useTripUpdates(tripId: string | null) {
  return useV2Query<TripUpdatesFeedV2>(
    ["/api/v2/trip-updates", "trip", tripId],
    Boolean(tripId),
    () => fetchTripUpdatesFeed({ tripId })
  );
}

/** Full active TripUpdates feed used to label stop ETA rows as scheduled vs predicted. */
export function useAllTripUpdates(enabled: boolean) {
  return useV2Query<TripUpdatesFeedV2>(
    ["/api/v2/trip-updates", "all"],
    enabled,
    () => fetchTripUpdatesFeed()
  );
}

/** Stop ETA card feed served from real TripUpdates predictions (never straight-line). */
export function useStopEtas(stopId: string | null) {
  return useV2Query<EtaResponseV2>(
    ["/api/v2/eta", stopId],
    Boolean(stopId),
    () => fetchStopEtasV2(stopId as string)
  );
}
