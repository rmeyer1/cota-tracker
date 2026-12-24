import { readFixture } from "./fixture-data";

interface FixtureSnapshot {
  staticVersion: string;
  vehicles: Array<{ id: string; timestamp: number }>;
}

const snapshots = readFixture<FixtureSnapshot[]>("vehicles-snapshots.v2.json");

/** Live v2 payload whose feedTime is far enough in the past to read as stale. */
export function staleSnapshotPayload(ageSeconds = 300): Record<string, unknown> {
  const base = snapshots[0];
  const nowSeconds = Math.floor(Date.now() / 1000);
  const timestamp = nowSeconds - ageSeconds;
  return {
    v: 2,
    feedTime: timestamp,
    serverTime: Date.now(),
    staticVersion: base.staticVersion,
    vehicles: base.vehicles.map((vehicle) => ({ ...vehicle, timestamp })),
  };
}

export const FRESHNESS_PILL = '[data-testid$="-freshness-pill"]:visible';
export const STALE_BANNER = '[data-testid="feed-banner-stale"]:visible';
export const OFFLINE_BANNER = '[data-testid="feed-banner-offline"]:visible';
