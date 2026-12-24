import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { HudAlert } from "@/ui/hud/types";

interface AlertsResponse {
  alerts: HudAlert[];
  count: number;
}

export function useAlerts() {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const { data, isLoading } = useQuery<AlertsResponse>({
    queryKey: ["api/alerts"],
    refetchInterval: 30000,
  });

  const alerts = useMemo(
    () => (data?.alerts ?? []).filter((alert) => !dismissed.has(alert.id)),
    [data, dismissed]
  );

  const dismiss = useCallback((id: string) => {
    setDismissed((prev) => new Set([...prev, id]));
  }, []);

  return { alerts, isLoading, dismiss };
}
