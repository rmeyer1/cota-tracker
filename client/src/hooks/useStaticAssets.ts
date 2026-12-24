import { useEffect, useState } from "react";
import type { ShapeBundleV2, StopBundleV2 } from "@shared/contract";
import { loadStaticAsset } from "@/transport/staticAssets";

export interface StaticAssetsState {
  shapes: ShapeBundleV2 | null;
  stops: StopBundleV2 | null;
  staticVersion: string | null;
}

const EMPTY: StaticAssetsState = { shapes: null, stops: null, staticVersion: null };

function requestVersion(staticVersion: string | null | undefined): string | null {
  if (!staticVersion || staticVersion === "live-v1") return null;
  return staticVersion;
}

/**
 * Loads the versioned shape and stop bundles for the current staticVersion.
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
    ])
      .then(([shapes, stops]) => {
        if (cancelled) return;
        setState({ shapes, stops, staticVersion: shapes.staticVersion });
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
