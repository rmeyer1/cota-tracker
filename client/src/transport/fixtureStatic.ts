import rawShapes from "@/fixtures/shapes.v2.json";
import rawTrips from "@/fixtures/trips.v2.json";
import {
  shapeBundleV2Schema,
  tripMapV2Schema,
  type ShapeBundleV2,
  type TripMapV2,
} from "@shared/contract";

export const fixtureShapeBundle: ShapeBundleV2 = shapeBundleV2Schema.parse(rawShapes);
export const fixtureTripMap: TripMapV2 = tripMapV2Schema.parse(rawTrips);
