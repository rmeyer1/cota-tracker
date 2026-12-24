import { describe, expect, it } from "vitest";
import { trimTraffic } from "../../../server/delivery/trafficView";
import type { TrafficData } from "../../../server/traffic";

function sampleTraffic(): TrafficData {
  const camera = (i: number) => ({
    id: `c${i}`,
    latitude: 39.9 + i * 0.001,
    longitude: -83 + i * 0.001,
    location: `Camera ${i}`,
    description: "Shoulder camera viewing interstate traffic",
    cameraViews: [
      { direction: "NB", smallUrl: "https://publicapi.ohgo.com/api/v1/cameras/small/c1", largeUrl: "https://publicapi.ohgo.com/api/v1/cameras/large/c1", mainRoute: "I-70" },
      { direction: "SB", smallUrl: "https://publicapi.ohgo.com/api/v1/cameras/small/c2", largeUrl: "https://publicapi.ohgo.com/api/v1/cameras/large/c2", mainRoute: "I-70" },
      { direction: "EB", smallUrl: "https://publicapi.ohgo.com/api/v1/cameras/small/c3", largeUrl: "https://publicapi.ohgo.com/api/v1/cameras/large/c3", mainRoute: "I-70" },
      { direction: "WB", smallUrl: "https://publicapi.ohgo.com/api/v1/cameras/small/c4", largeUrl: "https://publicapi.ohgo.com/api/v1/cameras/large/c4", mainRoute: "I-70" },
    ],
  });
  const incident = (i: number) => ({
    id: `i${i}`,
    latitude: 40 + i * 0.001,
    longitude: -82.9,
    description: "Crash on shoulder blocking right lane, expect delays",
    direction: "NB",
    roadName: "I-71",
    severity: "MAJOR",
    type: "ACCIDENT",
    startDate: "2026-01-01T00:00:00Z",
    isRoadClosed: i % 2 === 0,
  });
  return {
    incidents: Array.from({ length: 120 }, (_, i) => incident(i)),
    cameras: Array.from({ length: 140 }, (_, i) => camera(i)),
    lastUpdated: 1798105099000,
    enabled: true,
  };
}

describe("traffic payload trimming", () => {
  it("reduces the representative 141 KB payload without dropping client fields", () => {
    const before = sampleTraffic();
    const beforeBytes = Buffer.byteLength(JSON.stringify(before));
    const trimmed = trimTraffic(before);
    const afterBytes = Buffer.byteLength(JSON.stringify(trimmed));
    expect(beforeBytes).toBeGreaterThan(100_000);
    expect(afterBytes).toBeLessThan(beforeBytes * 0.6);
    expect(trimmed.incidents).toHaveLength(before.incidents.length);
    expect(trimmed.cameras).toHaveLength(before.cameras.length);
  });

  it("keeps incident fields the map renders and drops unused ones", () => {
    const [incident] = trimTraffic(sampleTraffic()).incidents;
    expect(Object.keys(incident).sort()).toEqual([
      "description",
      "id",
      "isRoadClosed",
      "latitude",
      "longitude",
      "roadName",
      "severity",
      "type",
    ]);
  });

  it("keeps only the first camera view for the popup", () => {
    const [camera] = trimTraffic(sampleTraffic()).cameras;
    expect(camera.cameraViews).toEqual([
      {
        direction: "NB",
        smallUrl: "https://publicapi.ohgo.com/api/v1/cameras/small/c1",
        largeUrl: "https://publicapi.ohgo.com/api/v1/cameras/large/c1",
        mainRoute: "I-70",
      },
    ]);
  });

  it("handles cameras without views", () => {
    const data: TrafficData = {
      incidents: [],
      cameras: [{ id: "c1", latitude: 40, longitude: -83, location: "", description: "", cameraViews: [] }],
      lastUpdated: 0,
      enabled: false,
    };
    expect(trimTraffic(data).cameras[0].cameraViews).toEqual([]);
  });
});
