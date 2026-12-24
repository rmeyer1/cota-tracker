import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { HudNearbyStop } from "@/ui/hud/types";

interface Location {
  latitude: number;
  longitude: number;
}

interface EtaResponse {
  results: HudNearbyStop[];
}

export function useNearbyEta(location: Location | null) {
  const { data, isLoading, error } = useQuery<EtaResponse>({
    queryKey: ["/api/eta", location?.latitude, location?.longitude],
    enabled: !!location,
    refetchInterval: 10000,
    queryFn: async () => {
      const params = new URLSearchParams({
        lat: String(location!.latitude),
        lon: String(location!.longitude),
      });
      const res = await apiRequest("GET", `/api/eta?${params}`);
      return res.json();
    },
  });

  return {
    results: data?.results ?? [],
    isLoading,
    error: error ? true : false,
  };
}
