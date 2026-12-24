import { describe, expect, it } from "vitest";
import {
  etaResponseV2Schema,
  stopTimeUpdateV2Schema,
  tripUpdatesFeedV2Schema,
} from "../../shared/contract";

const validStopTimeUpdate = {
  stopId: "HIGLONN2",
  stopSequence: 6,
  arrivalTime: 1798173240,
  departureTime: 1798173240,
  arrivalDelay: null,
  departureDelay: null,
  scheduleRelationship: 0,
};

const validFeed = {
  v: 2 as const,
  feedTime: 1798100929,
  serverTime: 1798105000,
  staticVersion: "2026-SEP-07-BB_20260924",
  tripUpdates: [
    {
      tripId: "1067020",
      routeId: "001",
      stopTimeUpdates: [validStopTimeUpdate],
    },
  ],
};

const validEta = {
  vehicleId: "11316",
  routeId: "001",
  tripId: "1067020",
  shapeId: "57602",
  directionId: 1 as const,
  stopId: "HIGLONN2",
  stopSequence: 6,
  predictedArrivalTime: 1798173240,
  predictedDepartureTime: 1798173240,
  arrivalDelay: null,
  etaMinutes: 1138,
  lat: 40.08769,
  lon: -83.09207,
};

const validEtaResponse = {
  v: 2 as const,
  feedTime: 1798105099,
  serverTime: 1798105100,
  staticVersion: "2026-SEP-07-BB_20260924",
  stopId: "HIGLONN2",
  etas: [validEta],
};

describe("v2 trip updates contract", () => {
  it("accepts predicted arrival times and honest nulls", () => {
    const feed = tripUpdatesFeedV2Schema.parse(validFeed);
    expect(feed.tripUpdates[0].stopTimeUpdates[0].arrivalTime).toBe(1798173240);
    const nullTimes = {
      ...validFeed,
      tripUpdates: [
        {
          tripId: "1067020",
          routeId: "001",
          stopTimeUpdates: [{ ...validStopTimeUpdate, arrivalTime: null, departureTime: null }],
        },
      ],
    };
    const parsedNulls = tripUpdatesFeedV2Schema.parse(nullTimes);
    expect(parsedNulls.tripUpdates[0].stopTimeUpdates[0].arrivalTime).toBeNull();
  });

  it("rejects malformed trip update payloads", () => {
    const badFeeds = [
      { ...validFeed, v: 1 },
      { ...validFeed, feedTime: -1 },
      { ...validFeed, staticVersion: "" },
      { ...validFeed, extra: true },
      { ...validFeed, tripUpdates: [{ ...validFeed.tripUpdates[0], tripId: "" }] },
      { ...validFeed, tripUpdates: [{ ...validFeed.tripUpdates[0], stopTimeUpdates: "nope" }] },
    ];
    for (const payload of badFeeds) {
      expect(tripUpdatesFeedV2Schema.safeParse(payload).success).toBe(false);
    }
    const badStu = [
      { ...validStopTimeUpdate, stopSequence: -1 },
      { ...validStopTimeUpdate, arrivalTime: 1.5 },
      { ...validStopTimeUpdate, scheduleRelationship: 3 },
      { ...validStopTimeUpdate, extra: true },
    ];
    for (const payload of badStu) {
      expect(stopTimeUpdateV2Schema.safeParse(payload).success).toBe(false);
    }
  });
});

describe("v2 eta contract", () => {
  it("accepts predicted arrival entries and null optional fields", () => {
    const parsed = etaResponseV2Schema.parse(validEtaResponse);
    expect(parsed.etas[0].predictedArrivalTime).toBe(1798173240);
    const withNulls = {
      ...validEtaResponse,
      etas: [
        {
          ...validEta,
          shapeId: null,
          directionId: null,
          stopSequence: null,
          predictedDepartureTime: null,
          arrivalDelay: null,
        },
      ],
    };
    expect(etaResponseV2Schema.safeParse(withNulls).success).toBe(true);
  });

  it("rejects malformed eta payloads", () => {
    const badResponses = [
      { ...validEtaResponse, v: 1 },
      { ...validEtaResponse, stopId: "" },
      { ...validEtaResponse, etas: [{ ...validEta, etaMinutes: -1 }] },
      { ...validEtaResponse, etas: [{ ...validEta, directionId: 2 }] },
      { ...validEtaResponse, etas: [{ ...validEta, predictedArrivalTime: -5 }] },
      { ...validEtaResponse, etas: [{ ...validEta, lat: 91 }] },
      { ...validEtaResponse, etas: [{ ...validEta, extra: 1 }] },
      { ...validEtaResponse, extra: 1 },
    ];
    for (const payload of badResponses) {
      expect(etaResponseV2Schema.safeParse(payload).success).toBe(false);
    }
  });
});
