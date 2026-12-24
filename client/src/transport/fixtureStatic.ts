import rawShapes from "@/fixtures/shapes.v2.json";
import rawStops from "@/fixtures/stops.v2.json";
import rawTrips from "@/fixtures/trips.v2.json";
import {
  shapeBundleV2Schema,
  stopBundleV2Schema,
  tripMapV2Schema,
  type ShapeBundleV2,
  type StopBundleV2,
  type TripBundleV2,
  type TripMapV2,
} from "@shared/contract";

export const fixtureShapeBundle: ShapeBundleV2 = shapeBundleV2Schema.parse(rawShapes);
export const fixtureTripMap: TripMapV2 = tripMapV2Schema.parse(rawTrips);
export const fixtureStopBundle: StopBundleV2 = stopBundleV2Schema.parse(rawStops);
export const fixtureTripBundle: TripBundleV2 = {
  v: 2,
  staticVersion: fixtureShapeBundle.staticVersion,
  trips: fixtureTripMap,
};
