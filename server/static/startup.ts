import { writeStoredStaticVersion } from "../gtfs-version";
import { bootstrapStaticBundles, createBootstrapDeps } from "./bootstrap";
import { startStaticRefreshLoop } from "./loop";
import { probeUpstreamGtfs } from "./upstream";
import { createStaticRefresher, type StaticRefresher } from "./refresh";
import { reloadStaticFromUpstream } from "./reload";
import { staticBundles, type StaticBundleStore } from "./store";

export interface StaticSubsystem {
  refresher: StaticRefresher;
  stop: () => void;
}

export interface StaticSubsystemOptions {
  store?: StaticBundleStore;
  waitForInit?: () => Promise<unknown>;
  startLoop?: boolean;
}

/**
 * Loads local bundles, wires the ETag/Last-Modified refresh path behind the
 * loader seam and starts the scheduled refresh loop.
 */
export function startStaticSubsystem(
  options: StaticSubsystemOptions = {},
): StaticSubsystem {
  const store = options.store ?? staticBundles;
  const deps = createBootstrapDeps(store);
  if (options.waitForInit) deps.waitForInit = options.waitForInit;
  void bootstrapStaticBundles(deps).catch((err) => {
    console.warn(`[Static] Bootstrap failed: ${(err as Error).message}`);
  });
  const refresher = createStaticRefresher({
    store,
    probe: (previous) => probeUpstreamGtfs(previous),
    reload: () => reloadStaticFromUpstream(),
    persistVersion: (version) => writeStoredStaticVersion(version),
    log: (message) => console.log(message),
  });
  const stop = options.startLoop === false ? () => {} : startStaticRefreshLoop(refresher);
  return { refresher, stop };
}
