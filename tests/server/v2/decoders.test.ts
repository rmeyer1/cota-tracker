import { describe, expect, it } from "vitest";
import { getFeedMessageType } from "../../../server/gtfs-realtime-proto";
import {
  decodeAlertFeed,
  decodeTripFeed,
  decodeVehicleFeed,
} from "../../../server/gtfs-realtime-decoders";

function encode(obj: Record<string, any>): Buffer {
  return Buffer.from(getFeedMessageType().encode(getFeedMessageType().fromObject(obj)).finish());
}

const header = { gtfsRealtimeVersion: "2.0", timestamp: 1798105099 };

const fullEntity = {
  id: "e1",
  vehicle: {
    trip: { tripId: "T1", routeId: "001", directionId: 0 },
    vehicle: { id: "v1", label: "lbl" },
    position: { latitude: 40.1, longitude: -83.1, bearing: 0, speed: 0 },
    timestamp: 1798105000,
    currentStopSequence: 0,
    stopId: "S1",
    currentStatus: 0,
  },
};

const minimalEntity = {
  id: "e2",
  vehicle: {
    trip: { tripId: "T2" },
    vehicle: { id: "v2" },
    position: { latitude: 40.1, longitude: -83.1 },
  },
};

const stoppedEntity = {
  id: "e3",
  vehicle: {
    trip: { tripId: "T3", directionId: 1 },
    vehicle: { id: "v3" },
    position: { latitude: 39.9, longitude: -82.9, bearing: 250, speed: 7.5 },
    currentStatus: 1,
    currentStopSequence: 4,
    stopId: "S4",
    timestamp: 5,
  },
};

const tripUpdateEntity = {
  id: "te1",
  tripUpdate: {
    trip: { tripId: "T1", routeId: "001" },
    stopTimeUpdate: [
      {
        stopId: "S1",
        stopSequence: 3,
        arrival: { time: 1798173240, delay: 30 },
        departure: { time: 1798173300, delay: -10 },
        scheduleRelationship: 1,
      },
      { stopId: "S2" },
    ],
  },
};

const alertEntities = [
  {
    id: "a1",
    alert: {
      activePeriod: [{ start: 1000, end: 2000 }],
      informedEntity: [{ routeId: "001", stopId: "S1" }],
      cause: 4,
      effect: 3,
      headerText: { translation: [{ text: "Detour" }] },
      descriptionText: { translation: [{ text: "Reroute" }] },
    },
  },
  { id: "a2", alert: {} },
];

const expectedFull = {
  vehicleId: "v1",
  tripId: "T1",
  routeId: "001",
  directionId: 0,
  latitude: 40.099998474121094,
  longitude: -83.0999984741211,
  bearing: 0,
  speed: 0,
  timestamp: 1798105000,
  label: "lbl",
  currentStopSequence: 0,
  stopId: "S1",
  currentStatus: "INCOMING_AT",
};

const expectedMinimal = {
  vehicleId: "v2",
  tripId: "T2",
  routeId: null,
  directionId: null,
  latitude: 40.099998474121094,
  longitude: -83.0999984741211,
  bearing: null,
  speed: null,
  timestamp: 0,
  label: "",
  currentStopSequence: null,
  stopId: null,
  currentStatus: null,
};

const expectedTrip = {
  tripId: "T1",
  routeId: "001",
  stopTimeUpdates: [
    {
      stopId: "S1",
      stopSequence: 3,
      arrivalDelay: 30,
      departureDelay: -10,
      arrivalTime: 1798173240,
      departureTime: 1798173300,
      scheduleRelationship: 1,
    },
    {
      stopId: "S2",
      stopSequence: null,
      arrivalDelay: null,
      departureDelay: null,
      arrivalTime: null,
      departureTime: null,
      scheduleRelationship: null,
    },
  ],
};

describe("honest vehicle decoder", () => {
  it("keeps absent speed/bearing/status as null and present zero values", () => {
    expect(decodeVehicleFeed(encode({ header, entity: [fullEntity] })).items).toEqual([expectedFull]);
    expect(decodeVehicleFeed(encode({ header, entity: [minimalEntity] })).items).toEqual([
      expectedMinimal,
    ]);
  });

  it("drops entities without coordinates and maps non-zero directions/statuses", () => {
    const entity = [{ id: "none", vehicle: { vehicle: { id: "no-pos" }, timestamp: 1 } }];
    const decoded = decodeVehicleFeed(
      encode({ header, entity: [...entity, stoppedEntity] }),
    ).items;
    expect(decoded).toHaveLength(1);
    expect(decoded[0]).toMatchObject({
      vehicleId: "v3",
      directionId: 1,
      bearing: 250,
      speed: 7.5,
      currentStatus: "STOPPED_AT",
      currentStopSequence: 4,
      stopId: "S4",
    });
  });
});

describe("honest trip-update and alert decoders", () => {
  it("retains predicted arrival/departure times, delays and scheduleRelationship", () => {
    const decoded = decodeTripFeed(
      encode({ header, entity: [tripUpdateEntity] }),
    ).items;
    expect(decoded).toEqual([expectedTrip]);
  });

  it("decodes alerts with cause/effect labels and informed entities", () => {
    const decoded = decodeAlertFeed(
      encode({ header, entity: alertEntities }),
    ).items;
    expect(decoded[0]).toEqual({
      id: "a1",
      headerText: "Detour",
      descriptionText: "Reroute",
      cause: "STRIKE",
      effect: "SIGNIFICANT_DELAYS",
      routeIds: ["001"],
      stopIds: ["S1"],
      activePeriods: [{ start: 1000, end: 2000 }],
    });
    expect(decoded[1]).toMatchObject({
      id: "a2",
      headerText: "",
      descriptionText: "",
      cause: "UNKNOWN",
      effect: "UNKNOWN",
      routeIds: [],
      stopIds: [],
      activePeriods: [],
    });
  });
});
