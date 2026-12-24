import { describe, expect, it } from "vitest";
import type { VehiclesSnapshotV2 } from "../../shared/contract";
import { createFixtureSource } from "../../client/src/transport/fixtureSource";
import { fixtureSnapshots } from "../../client/src/transport/fixtureSnapshots";
import { createDedupeFilter } from "../../client/src/transport/snapshotDedupe";
import { FakeClock } from "./helpers/fakeClock";

function makeSnapshot(
  feedTime: number,
  id: string,
  timestamp: number
): VehiclesSnapshotV2 {
  return {
    v: 2,
    feedTime,
    serverTime: feedTime * 1000 + 1000,
    staticVersion: "test",
    vehicles: [
      {
        id,
        routeId: "001",
        tripId: null,
        shapeId: null,
        directionId: null,
        lat: 39.96,
        lon: -83.0,
        bearing: null,
        speed: null,
        timestamp,
        stopId: null,
        stopSequence: null,
      },
    ],
  };
}

describe("snapshot dedupe", () => {
  it("drops a repeated feedTime and keeps only advancing per-vehicle fixes", () => {
    const filter = createDedupeFilter();
    const first = filter.accept(makeSnapshot(100, "bus-1", 95));
    expect(first).not.toBeNull();
    expect(filter.accept(makeSnapshot(100, "bus-1", 95))).toBeNull();

    const olderFix = {
      ...makeSnapshot(130, "bus-1", 90),
      vehicles: [makeSnapshot(130, "bus-1", 90).vehicles[0], makeSnapshot(130, "bus-2", 125).vehicles[0]],
    };
    const accepted = filter.accept(olderFix);
    expect(accepted?.vehicles.map((fix) => fix.id)).toEqual(["bus-2"]);
  });

  it("replaying the committed fixture yields zero duplicate fixes", () => {
    const clock = new FakeClock();
    const source = createFixtureSource(fixtureSnapshots, { speed: 1, clock });
    const dedupe = createDedupeFilter();
    const seen = new Set<string>();
    let duplicates = 0;
    let acceptedSnapshots = 0;

    const unsubscribe = source.subscribe((snapshot) => {
      const accepted = dedupe.accept(snapshot);
      if (!accepted) return;
      acceptedSnapshots += 1;
      for (const fix of accepted.vehicles) {
        const key = `${fix.id}:${fix.timestamp}`;
        if (seen.has(key)) duplicates += 1;
        seen.add(key);
      }
    });
    clock.advance(10 * 60 * 1000);
    unsubscribe();

    expect(acceptedSnapshots).toBe(fixtureSnapshots.length - 1);
    expect(duplicates).toBe(0);
    expect(seen.size).toBeGreaterThan(0);
  });
});
