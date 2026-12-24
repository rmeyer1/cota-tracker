import { describe, expect, it } from "vitest";
import {
  shapeBundleV2Schema,
  tripMapV2Schema,
  vehicleFixV2Schema,
  vehiclesSnapshotListV2Schema,
} from "../../shared/contract";
import rawSnapshots from "../../client/src/fixtures/vehicles-snapshots.v2.json";
import rawShapes from "../../client/src/fixtures/shapes.v2.json";
import rawTrips from "../../client/src/fixtures/trips.v2.json";

const snapshots = vehiclesSnapshotListV2Schema.parse(rawSnapshots);
const shapes = shapeBundleV2Schema.parse(rawShapes);
const trips = tripMapV2Schema.parse(rawTrips);

describe("committed fixtures", () => {
  it("contains at least 20 sequential snapshots with a duplicate feed payload", () => {
    expect(snapshots.length).toBeGreaterThanOrEqual(20);
    const duplicateIndex = snapshots.findIndex(
      (snapshot, index) => index > 0 && snapshot.feedTime === snapshots[index - 1].feedTime
    );
    expect(duplicateIndex).toBeGreaterThan(0);
    const previous = snapshots[duplicateIndex - 1];
    const duplicate = snapshots[duplicateIndex];
    expect(duplicate.feedTime).toBe(previous.feedTime);
    expect(duplicate.vehicles).toEqual(previous.vehicles);
    expect(duplicate.serverTime).toBeGreaterThan(previous.serverTime);
  });

  it("advances feedTime monotonically and is repeatable", () => {
    for (let i = 1; i < snapshots.length; i++) {
      expect(snapshots[i].feedTime).toBeGreaterThanOrEqual(snapshots[i - 1].feedTime);
    }
    const parsedAgain = vehiclesSnapshotListV2Schema.parse(rawSnapshots);
    expect(parsedAgain).toEqual(snapshots);
  });

  it("keeps honest nulls for absent feed fields", () => {
    const fixes = snapshots.flatMap((snapshot) => snapshot.vehicles);
    expect(fixes.some((fix) => fix.speed === null)).toBe(true);
    expect(fixes.some((fix) => fix.bearing === null)).toBe(true);
    expect(fixes.some((fix) => fix.status === undefined)).toBe(true);
    for (const fix of fixes) expect(vehicleFixV2Schema.safeParse(fix).success).toBe(true);
  });

  it("references valid shapes and trips for every fix", () => {
    for (const snapshot of snapshots) {
      for (const fix of snapshot.vehicles) {
        if (fix.tripId) {
          const trip = trips[fix.tripId];
          expect(trip).toBeDefined();
          expect(trip.routeId).toBe(fix.routeId);
          expect(trip.shapeId).toBe(fix.shapeId);
          expect(trip.directionId).toBe(fix.directionId);
        }
        if (fix.shapeId) expect(shapes.shapes[fix.shapeId]).toBeDefined();
      }
    }
  });

  it("provides monotonic shape cumulative distances and route references", () => {
    const entries = Object.values(shapes.shapes);
    expect(entries.length).toBeGreaterThan(0);
    for (const geometry of entries) {
      expect(geometry.lon.length).toBe(geometry.cumM.length);
      for (let i = 1; i < geometry.cumM.length; i++) {
        expect(geometry.cumM[i]).toBeGreaterThanOrEqual(geometry.cumM[i - 1]);
      }
    }
    for (const refs of Object.values(shapes.routeShapes)) {
      for (const ref of refs) expect(shapes.shapes[ref.shapeId]).toBeDefined();
    }
    expect(Object.keys(trips).length).toBeGreaterThan(0);
  });
});
