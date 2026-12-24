import { useQuery } from "@tanstack/react-query";
import type { HudWeather } from "@/ui/hud/types";

export function useWeather() {
  const { data, isLoading } = useQuery<HudWeather>({
    queryKey: ["/api/weather"],
    refetchInterval: 300000,
  });
  return { weather: data ?? null, isLoading };
}
