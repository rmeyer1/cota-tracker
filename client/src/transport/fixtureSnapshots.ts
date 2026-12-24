import rawSnapshots from "@/fixtures/vehicles-snapshots.v2.json";
import { vehiclesSnapshotListV2Schema, type VehiclesSnapshotV2 } from "@shared/contract";

export const fixtureSnapshots: VehiclesSnapshotV2[] = vehiclesSnapshotListV2Schema.parse(rawSnapshots);
