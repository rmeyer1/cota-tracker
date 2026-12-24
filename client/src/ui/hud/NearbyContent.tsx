import { useNearbyEta } from "@/hooks/useNearbyEta";
import { NearbyList } from "./NearbyList";

interface NearbyContentProps {
  location: { latitude: number; longitude: number } | null;
}

export function NearbyContent({ location }: NearbyContentProps) {
  const { results, isLoading, error } = useNearbyEta(location);

  if (!location) {
    return (
      <p className="hud-text-12 hud-muted py-4" data-testid="nearby-no-location">
        Waiting for your location…
      </p>
    );
  }

  return <NearbyList results={results} isLoading={isLoading} error={error} />;
}
