import type { VehicleFixV2, VehiclesSnapshotV2 } from "@shared/contract";

export interface DedupeFilter {
  accept(snapshot: VehiclesSnapshotV2): VehiclesSnapshotV2 | null;
  reset(): void;
}

interface FixSignature {
  timestamp: number;
  fingerprint: string;
}

function fingerprint(fix: VehicleFixV2): string {
  return [
    fix.routeId,
    fix.lat,
    fix.lon,
    fix.bearing,
    fix.speed,
    fix.stopId,
    fix.stopSequence,
    fix.status ?? "",
  ].join("|");
}

function hasAdvanced(previous: FixSignature | undefined, fix: VehicleFixV2): boolean {
  if (!previous) return true;
  if (previous.timestamp > 0) return fix.timestamp > previous.timestamp;
  if (fix.timestamp > 0) return true;
  // Both timestamps unknown (0): fall back to content comparison so fixes do not freeze.
  return fingerprint(fix) !== previous.fingerprint;
}

/**
 * Drops snapshots whose feedTime does not advance and keeps only vehicle fixes
 * whose per-vehicle timestamp advances beyond the last accepted fix.
 */
export function createDedupeFilter(): DedupeFilter {
  let lastFeedTime: number | null = null;
  const lastFixes = new Map<string, FixSignature>();

  return {
    accept(snapshot) {
      if (lastFeedTime !== null && snapshot.feedTime <= lastFeedTime) return null;
      lastFeedTime = snapshot.feedTime;

      const accepted = snapshot.vehicles.filter((fix) => {
        const previous = lastFixes.get(fix.id);
        if (!hasAdvanced(previous, fix)) return false;
        lastFixes.set(fix.id, { timestamp: fix.timestamp, fingerprint: fingerprint(fix) });
        return true;
      });

      if (snapshot.vehicles.length > 0 && accepted.length === 0) return null;
      return accepted.length === snapshot.vehicles.length
        ? snapshot
        : { ...snapshot, vehicles: accepted };
    },
    reset() {
      lastFeedTime = null;
      lastFixes.clear();
    },
  };
}
