import { describe, expect, it } from "vitest";
import { buildNextStops, buildStopEtaTimeline } from "../../client/src/domain/stopEta";
import type { EtaEntryV2, TripUpdatesFeedV2 } from "../../shared/contract";

function eta(overrides: Partial<EtaEntryV2> = {}): EtaEntryV2 {
  return {
    vehicleId: "v1",
    routeId: "003",
    tripId: "T1",
    shapeId: null,
    directionId: 0,
    stopId: "S1",
    stopSequence: 4,
    predictedArrivalTime: 2000,
    predictedDepartureTime: null,
    arrivalDelay: null,
    etaMinutes: 4,
    lat: 39.96,
    lon: -83,
    ...overrides,
  };
}

function feed(
  scheduleRelationship: number | null,
  arrivalTime: number | null = 2000
): TripUpdatesFeedV2 {
  return {
    v: 2,
    feedTime: 1000,
    serverTime: 1000000,
    staticVersion: "v",
    tripUpdates: [
      {
        tripId: "T1",
        routeId: "003",
        stopTimeUpdates: [
          {
            stopId: "S1",
            stopSequence: 4,
            arrivalTime,
            departureTime: null,
            arrivalDelay: null,
            departureDelay: null,
            scheduleRelationship,
          },
          {
            stopId: "S2",
            stopSequence: 5,
            arrivalTime: 2060,
            departureTime: null,
            arrivalDelay: null,
            departureDelay: null,
            scheduleRelationship: 2,
          },
        ],
      },
    ],
  };
}

describe("stop ETA card timeline", () => {
  it("marks scheduleRelationship=0 rows as scheduled and keeps predictions", () => {
    const timeline = buildStopEtaTimeline({
      stopId: "S1",
      etas: [eta()],
      tripUpdates: [feed(0)],
      tripMap: { T1: { routeId: "003", shapeId: null, directionId: 0, headsign: "Easton" } },
    });
    expect(timeline.rows).toHaveLength(1);
    expect(timeline.rows[0].status).toBe("scheduled");
    expect(timeline.rows[0].headsign).toBe("Easton");
  });

  it("treats realtime estimates and absent relationships as predicted", () => {
    for (const rel of [null, 2]) {
      const timeline = buildStopEtaTimeline({
        stopId: "S1",
        etas: [eta()],
        tripUpdates: [feed(rel)],
      });
      expect(timeline.rows[0].status).toBe("predicted");
    }
  });

  it("drops skipped stop updates", () => {
    const timeline = buildStopEtaTimeline({
      stopId: "S1",
      etas: [eta()],
      tripUpdates: [feed(1)],
    });
    expect(timeline.rows).toEqual([]);
  });
});

describe("next stops timeline", () => {
  it("lists upcoming stops after the current sequence with scheduled tags", () => {
    const rows = buildNextStops({
      feed: feed(0),
      tripId: "T1",
      stops: { S2: { stopName: "Second" } },
      afterStopSequence: 4,
    });
    expect(rows.map((row) => row.stopId)).toEqual(["S2"]);
    expect(rows[0].stopName).toBe("Second");
    expect(rows[0].status).toBe("predicted");
  });

  it("returns no rows without a feed, trip or matching update", () => {
    expect(buildNextStops({ feed: null, tripId: "T1", stops: null })).toEqual([]);
    expect(buildNextStops({ feed: feed(0), tripId: null, stops: null })).toEqual([]);
    expect(buildNextStops({ feed: feed(0), tripId: "NOPE", stops: null })).toEqual([]);
  });
});
