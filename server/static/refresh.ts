import type { UpstreamProbe } from "./upstream";
import type { StaticSnapshot } from "./snapshot";
import type { StaticBundleStore } from "./store";
import { isFeedExpired } from "./freshness";
export type { UpstreamProbe } from "./upstream";

export interface RefreshDeps {
  store: StaticBundleStore;
  probe: (previous: UpstreamProbe | null) => Promise<UpstreamProbe>;
  reload: () => Promise<StaticSnapshot | null>;
  persistVersion?: (version: string) => Promise<void>;
  persistMarker?: (probe: UpstreamProbe) => Promise<void>;
  now?: () => number;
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

function isExpired(store: StaticBundleStore, nowMs: number): boolean {
  const feedDates = store.current()?.feedDates;
  return feedDates ? isFeedExpired(feedDates, nowMs) : false;
}

/** Polls upstream headers and rebuilds bundles when the static feed changes. */
export function createStaticRefresher(deps: RefreshDeps): StaticRefresher {
  let seen: UpstreamProbe | null = null;

  async function applyChanged(next: UpstreamProbe): Promise<RefreshResult> {
    let snapshot: StaticSnapshot | null;
    try {
      snapshot = await deps.reload();
    } catch (err) {
      deps.log?.(`[Static] Reload failed: ${(err as Error).message}`);
      return { refreshed: false, reason: "no-snapshot", staticVersion: currentVersion(deps.store) };
    }
    if (!snapshot) {
      return { refreshed: false, reason: "no-snapshot", staticVersion: currentVersion(deps.store) };
    }
    seen = next;
    if (currentVersion(deps.store) === snapshot.staticVersion) {
      await deps.persistMarker?.(next);
      return { refreshed: false, reason: "same-version", staticVersion: snapshot.staticVersion };
    }
    deps.store.set(snapshot);
    await deps.persistVersion?.(snapshot.staticVersion);
    await deps.persistMarker?.(next);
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
    const changed = shouldRefresh(seen, next);
    // An expired local feed means local files no longer match live service even
    // when the zip headers look unchanged, so force a reload to pull the new feed.
    const expired = isExpired(deps.store, deps.now?.() ?? Date.now());
    if (!changed && !expired) {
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
