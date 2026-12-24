import { useEffect, useState } from "react";
import type { ShapeBundleV2, StopBundleV2, TripBundleV2 } from "@shared/contract";
import { loadStaticAsset } from "@/transport/staticAssets";

export interface StaticAssetsState {
  shapes: ShapeBundleV2 | null;
  stops: StopBundleV2 | null;
  trips: TripBundleV2 | null;
  staticVersion: string | null;
}

const EMPTY: StaticAssetsState = {
  shapes: null,
  stops: null,
  trips: null,
  staticVersion: null,
};

function requestVersion(staticVersion: string | null | undefined): string | null {
  if (!staticVersion || staticVersion === "live-v1") return null;
  return staticVersion;
}

/**
 * Loads the versioned shape, stop and trip bundles for the current staticVersion.
 * Bundles are requested once per version; later route switches reuse cache.
 */
export function useStaticAssets(staticVersion: string | null | undefined): StaticAssetsState {
  const [state, setState] = useState<StaticAssetsState>(EMPTY);
  const version = requestVersion(staticVersion);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadStaticAsset<ShapeBundleV2>("shapes", version, { offlineFallback: true }),
      loadStaticAsset<StopBundleV2>("stops", version, { offlineFallback: true }),
      loadStaticAsset<TripBundleV2>("trips", version, { offlineFallback: true }),
    ])
      .then(([shapes, stops, trips]) => {
        if (cancelled) return;
        setState({ shapes, stops, trips, staticVersion: shapes.staticVersion });
      })
      .catch(() => {
        if (!cancelled) setState(EMPTY);
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  return state;
}
