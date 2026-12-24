import { describe, expect, it } from "vitest";
import { request, serveV1 } from "./helpers";

describe("v1 /api/traffic delivery", () => {
  it("serves trimmed traffic with cache headers", async () => {
    const { server, url } = await serveV1();
    const response = await request(`${url}/api/traffic`);
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toContain("s-maxage=15");
    expect(response.headers.etag).toBeTruthy();
    expect(JSON.parse(response.body)).toEqual({
      incidents: [],
      cameras: [],
      lastUpdated: 0,
      enabled: false,
    });
    server.close();
  });
});
