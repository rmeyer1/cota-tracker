import type { StaticSnapshot } from "./snapshot";
import type { StaticBundleStore } from "./store";

export interface UpstreamProbe {
  etag: string | null;
  lastModified: string | null;
  notModified?: boolean;
}

export interface RefreshDeps {
  store: StaticBundleStore;
  probe: (previous: UpstreamProbe | null) => Promise<UpstreamProbe>;
  reload: () => Promise<StaticSnapshot | null>;
  persistVersion?: (version: string) => Promise<void>;
  log?: (message: string) => void;
}

export type RefreshReason =
  | "changed"
  | "unchanged"
  | "same-version"
  | "no-snapshot"
  | "probe-failed";

export interface RefreshResult {
  refreshed: boolean;
  reason: RefreshReason;
  staticVersion: string | null;
}

/** A change is signalled by a 200 response carrying a new ETag or Last-Modified. */
export function shouldRefresh(previous: UpstreamProbe | null, next: UpstreamProbe): boolean {
  if (!previous || next.notModified) return false;
  if (next.etag && next.etag !== previous.etag) return true;
  if (next.lastModified && next.lastModified !== previous.lastModified) return true;
  return false;
}

export interface StaticRefresher {
  seed(probe: UpstreamProbe): void;
  check(): Promise<RefreshResult>;
}

function currentVersion(store: StaticBundleStore): string | null {
  return store.current()?.staticVersion ?? null;
}

/** Polls upstream headers and rebuilds bundles when the static feed changes. */
export function createStaticRefresher(deps: RefreshDeps): StaticRefresher {
  let seen: UpstreamProbe | null = null;

  async function applyChanged(next: UpstreamProbe): Promise<RefreshResult> {
    seen = next;
    const snapshot = await deps.reload();
    if (!snapshot) {
      return { refreshed: false, reason: "no-snapshot", staticVersion: currentVersion(deps.store) };
    }
    if (currentVersion(deps.store) === snapshot.staticVersion) {
      return { refreshed: false, reason: "same-version", staticVersion: snapshot.staticVersion };
    }
    deps.store.set(snapshot);
    await deps.persistVersion?.(snapshot.staticVersion);
    deps.log?.(`[Static] Loaded static version ${snapshot.staticVersion}`);
    return { refreshed: true, reason: "changed", staticVersion: snapshot.staticVersion };
  }

  async function check(): Promise<RefreshResult> {
    let next: UpstreamProbe;
    try {
      next = await deps.probe(seen);
    } catch (err) {
      deps.log?.(`[Static] Refresh probe failed: ${(err as Error).message}`);
      return { refreshed: false, reason: "probe-failed", staticVersion: currentVersion(deps.store) };
    }
    if (!shouldRefresh(seen, next)) {
      if (!next.notModified) seen = next;
      return { refreshed: false, reason: "unchanged", staticVersion: currentVersion(deps.store) };
    }
    return applyChanged(next);
  }

  return {
    seed(probe: UpstreamProbe) {
      seen = probe;
    },
    check,
  };
}
