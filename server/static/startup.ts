import { writeStoredStaticVersion } from "../gtfs-version";
import { bootstrapStaticBundles, createBootstrapDeps } from "./bootstrap";
import { startStaticRefreshLoop } from "./loop";
import { probeUpstreamGtfs, type UpstreamProbe } from "./upstream";
import { createStaticRefresher, type StaticRefresher } from "./refresh";
import { reloadStaticFromUpstream } from "./reload";
import { staticBundles, type StaticBundleStore } from "./store";
import { createProbeMarkerStore, type ProbeMarkerStore } from "./marker";

export interface StaticSubsystem {
  refresher: StaticRefresher;
  stop: () => void;
}

export interface StaticSubsystemOptions {
  store?: StaticBundleStore;
  waitForInit?: () => Promise<unknown>;
  startLoop?: boolean;
  /** Compare the local feed against the upstream zip on boot (default true). */
  freshness?: boolean;
  /** Overrides the upstream zip probe (tests); defaults to a HEAD request. */
  probe?: (previous: UpstreamProbe | null) => Promise<UpstreamProbe>;
  /** Overrides the zip download/extract used for a stale local feed (tests). */
  download?: () => Promise<void>;
  markers?: ProbeMarkerStore;
  now?: () => number;
}

async function seedRefresher(
  refresher: StaticRefresher,
  markers: ProbeMarkerStore,
): Promise<void> {
  const marker = await markers.read();
  if (marker) refresher.seed(marker);
}

/**
 * Loads local bundles, runs a boot freshness check so an expired or changed
 * upstream feed replaces stale local files, and starts the refresh loop.
 */
export function startStaticSubsystem(
  options: StaticSubsystemOptions = {},
): StaticSubsystem {
  const store = options.store ?? staticBundles;
  const markers = options.markers ?? createProbeMarkerStore();
  const probe = options.probe ?? ((previous) => probeUpstreamGtfs(previous));
  const deps = createBootstrapDeps(store, options.freshness !== false);
  if (options.waitForInit) deps.waitForInit = options.waitForInit;
  if (options.freshness !== false) {
    deps.probe = probe;
    deps.markers = markers;
    if (options.download) deps.download = options.download;
    if (options.now) deps.now = options.now;
  }
  const refresher = createStaticRefresher({
    store,
    probe,
    reload: () => reloadStaticFromUpstream(),
    persistVersion: (version) => writeStoredStaticVersion(version),
    persistMarker: (marker) => markers.write(marker),
    now: options.now,
    log: (message) => console.log(message),
  });
  const startLoop = options.startLoop !== false;
  const stop = startLoop ? startStaticRefreshLoop(refresher) : () => {};

  void (async () => {
    await seedRefresher(refresher, markers);
    try {
      await bootstrapStaticBundles(deps);
      await seedRefresher(refresher, markers);
    } catch (err) {
      console.warn(`[Static] Bootstrap failed: ${(err as Error).message}`);
    }
  })();
  return { refresher, stop };
}
