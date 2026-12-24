import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { decodeVehicleFeed } from "../../../server/gtfs-realtime-decoders";
import { bootstrapStaticBundles } from "../../../server/static/bootstrap";
import { describeStaticStatus } from "../../../server/static/diagnostics";
import { evaluateFreshness, isFeedExpired } from "../../../server/static/freshness";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import { createStaticBundleStore } from "../../../server/static/store";
import { buildVehiclesSnapshot } from "../../../server/v2/snapshot";
import { describeShapeResolution } from "../../../server/v2/resolution";

const repoRoot = path.resolve(import.meta.dirname, "..", "..", "..");
const committedDir = path.join(repoRoot, "gtfs-data");
const currentDir = path.join(repoRoot, "tests", "fixtures", "gtfs-current");
const feedsDir = path.join(repoRoot, "tests", "fixtures", "vehicle-feeds");

const NOW_DURING_CURRENT_FEED = Date.UTC(2026, 11, 24, 12, 0, 0);
const CURRENT_VERSION = "2026-SEP-07-BB_20260924";

const staleSnapshot = loadStaticSnapshotFromDir(committedDir)!;
const currentSnapshot = loadStaticSnapshotFromDir(currentDir)!;

function decodeCapturedVehicles() {
  const files = fs.readdirSync(feedsDir).filter((name) => name.endsWith(".pb")).sort();
  return files.flatMap((name) => decodeVehicleFeed(fs.readFileSync(path.join(feedsDir, name))).items);
}

const capturedVehicles = decodeCapturedVehicles();

function memoryMarkers(initial: { etag: string | null; lastModified: string | null } | null = null) {
  let stored = initial;
  return {
    read: async () => stored,
    write: vi.fn(async (probe: { etag: string | null; lastModified: string | null }) => {
      stored = { etag: probe.etag, lastModified: probe.lastModified };
    }),
  };
}

describe("prod-shaped trip -> shape resolution regression (#63)", () => {
  it("fails all captured realtime trips against the stale committed GTFS feed", () => {
    expect(staleSnapshot.staticVersion).toBe("2026-JAN-05-BB_20251230");
    const snapshot = buildVehiclesSnapshot(capturedVehicles, {
      feedTimeMs: 1798105099000,
      serverTime: 1798105104943,
      staticVersion: staleSnapshot.staticVersion,
      tripIndex: staleSnapshot.trips.trips,
    });
    expect(snapshot.vehicles).toHaveLength(614);
    expect(snapshot.vehicles.filter((fix) => fix.tripId !== null)).toHaveLength(614);
    expect(snapshot.vehicles.filter((fix) => fix.shapeId !== null)).toEqual([]);
    expect(snapshot.vehicles.filter((fix) => fix.directionId !== null)).toEqual([]);
  });

  it("resolves every captured realtime trip against the current upstream feed", () => {
    expect(currentSnapshot.staticVersion).toBe(CURRENT_VERSION);
    expect(Object.keys(currentSnapshot.trips.trips)).toHaveLength(5976);
    expect(Object.keys(currentSnapshot.shapes.shapes)).toHaveLength(141);
    const snapshot = buildVehiclesSnapshot(capturedVehicles, {
      feedTimeMs: 1798105099000,
      serverTime: 1798105104943,
      staticVersion: currentSnapshot.staticVersion,
      tripIndex: currentSnapshot.trips.trips,
    });
    expect(snapshot.vehicles).toHaveLength(614);
    const resolved = snapshot.vehicles.filter((fix) => fix.shapeId !== null);
    expect(resolved).toHaveLength(614);
    for (const fix of resolved) {
      const entry = currentSnapshot.trips.trips[fix.tripId!];
      expect(entry.shapeId).toBe(fix.shapeId);
      expect(currentSnapshot.shapes.shapes[fix.shapeId!]).toBeDefined();
      expect(fix.directionId).toBe(entry.directionId);
    }
    const stats = describeShapeResolution(capturedVehicles, currentSnapshot);
    expect(stats).toMatchObject({
      staticVersion: CURRENT_VERSION,
      withTripId: 614,
      tripMatched: 614,
      shapeResolved: 614,
      resolutionRate: 1,
      unresolvedTripIds: [],
    });
  });

  it("reports unresolved rows and a zero rate when the static feed is stale", () => {
    const stats = describeShapeResolution(capturedVehicles, staleSnapshot);
    expect(stats).toMatchObject({
      staticVersion: "2026-JAN-05-BB_20251230",
      withTripId: 614,
      tripMatched: 0,
      shapeResolved: 0,
      resolutionRate: 0,
    });
    expect(stats.unresolvedTripIds).toHaveLength(5);
    const status = describeStaticStatus(
      (() => {
        const store = createStaticBundleStore();
        store.set(staleSnapshot);
        return store;
      })(),
      capturedVehicles,
      NOW_DURING_CURRENT_FEED,
    );
    expect(status.feedExpired).toBe(true);
    expect(status.shapeResolution.resolutionRate).toBe(0);
  });
});

describe("static freshness detection", () => {
  it("marks the committed January feed expired on 2026-12-24", () => {
    expect(staleSnapshot.feedDates).toEqual({
      feedStartDate: "20260105",
      feedEndDate: "20260503",
    });
    expect(isFeedExpired(staleSnapshot.feedDates!, NOW_DURING_CURRENT_FEED)).toBe(true);
    expect(isFeedExpired(currentSnapshot.feedDates!, NOW_DURING_CURRENT_FEED)).toBe(false);
  });

  it("requires refresh for expired feeds, unknown provenance and changed zip probes", () => {
    const probe = { etag: '"new"', lastModified: "Tue, 08 Dec 2026 20:32:33 GMT" };
    expect(
      evaluateFreshness({
        marker: probe,
        upstream: probe,
        feedDates: staleSnapshot.feedDates!,
        nowMs: NOW_DURING_CURRENT_FEED,
      }),
    ).toMatchObject({ decision: "feed-expired", needsRefresh: true, feedExpired: true });
    expect(
      evaluateFreshness({
        marker: null,
        upstream: probe,
        feedDates: currentSnapshot.feedDates!,
        nowMs: NOW_DURING_CURRENT_FEED,
      }),
    ).toMatchObject({ decision: "provenance-unknown", needsRefresh: true });
    expect(
      evaluateFreshness({
        marker: { etag: '"old"', lastModified: null },
        upstream: probe,
        feedDates: currentSnapshot.feedDates!,
        nowMs: NOW_DURING_CURRENT_FEED,
      }),
    ).toMatchObject({ decision: "upstream-changed", needsRefresh: true });
    expect(
      evaluateFreshness({
        marker: probe,
        upstream: probe,
        feedDates: currentSnapshot.feedDates!,
        nowMs: NOW_DURING_CURRENT_FEED,
      }),
    ).toMatchObject({ decision: "up-to-date", needsRefresh: false });
  });
});

describe("bootstrap self-heals a stale local static feed", () => {
  it("downloads the current feed, publishes its trip map and re-imports Postgres", async () => {
    let local = staleSnapshot;
    const store = createStaticBundleStore();
    const markers = memoryMarkers();
    const reimport = vi.fn(async () => {});
    const writeStoredVersion = vi.fn(async () => {});
    const upstream = { etag: '"dec-2026"', lastModified: "Tue, 08 Dec 2026 20:32:33 GMT" };
    const result = await bootstrapStaticBundles({
      store,
      loadLocal: () => local,
      readStoredVersion: async () => ({
        configured: true,
        version: "2026-JAN-05-BB_20251230",
      }),
      writeStoredVersion,
      hasData: async () => true,
      reimport,
      probe: async () => upstream,
      markers,
      download: async () => {
        local = currentSnapshot;
      },
      now: () => NOW_DURING_CURRENT_FEED,
    });

    expect(store.current()?.staticVersion).toBe(CURRENT_VERSION);
    expect(result).toEqual({ staticVersion: CURRENT_VERSION, reloadedDb: true });
    expect(reimport).toHaveBeenCalledTimes(1);
    expect(writeStoredVersion).toHaveBeenCalledWith(CURRENT_VERSION);
    expect(markers.write).toHaveBeenCalledWith(upstream);
    const snapshot = buildVehiclesSnapshot(capturedVehicles, {
      feedTimeMs: 1798105099000,
      serverTime: 1798105104943,
      staticVersion: store.current()!.staticVersion,
      tripIndex: store.current()!.trips.trips,
    });
    expect(snapshot.vehicles.filter((fix) => fix.shapeId === null)).toEqual([]);
  });

  it("serves the current feed without downloading when marker and dates are current", async () => {
    const markers = memoryMarkers();
    const upstream = { etag: '"dec-2026"', lastModified: null };
    await markers.write(upstream);
    const download = vi.fn(async () => {});
    const reimport = vi.fn(async () => {});
    const store = createStaticBundleStore();
    const result = await bootstrapStaticBundles({
      store,
      loadLocal: () => currentSnapshot,
      readStoredVersion: async () => ({ configured: true, version: CURRENT_VERSION }),
      writeStoredVersion: vi.fn(async () => {}),
      hasData: async () => true,
      reimport,
      probe: async () => upstream,
      markers,
      download,
      now: () => NOW_DURING_CURRENT_FEED,
    });
    expect(download).not.toHaveBeenCalled();
    expect(reimport).not.toHaveBeenCalled();
    expect(result).toEqual({ staticVersion: CURRENT_VERSION, reloadedDb: false });
  });

  it("keeps serving local files and logs when the upstream download fails", async () => {
    const logs: string[] = [];
    const store = createStaticBundleStore();
    const result = await bootstrapStaticBundles({
      store,
      loadLocal: () => staleSnapshot,
      readStoredVersion: async () => ({ configured: true, version: "2026-JAN-05-BB_20251230" }),
      writeStoredVersion: vi.fn(async () => {}),
      hasData: async () => true,
      reimport: vi.fn(async () => {}),
      probe: async () => ({ etag: '"dec-2026"', lastModified: null }),
      markers: memoryMarkers(),
      download: async () => {
        throw new Error("offline");
      },
      now: () => NOW_DURING_CURRENT_FEED,
      log: (message) => logs.push(message),
    });
    expect(store.current()?.staticVersion).toBe("2026-JAN-05-BB_20251230");
    expect(result.staticVersion).toBe("2026-JAN-05-BB_20251230");
    expect(logs.some((line) => line.includes("Upstream download failed"))).toBe(true);
  });
});
