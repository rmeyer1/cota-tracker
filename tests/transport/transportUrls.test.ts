import { describe, expect, it, vi } from "vitest";
import {
  deriveApiBase,
  deriveVehiclesUrl,
  deriveVehiclesWsUrl,
} from "../../client/src/config/transportUrls";

const httpsLocation = { protocol: "https:", host: "cota-tracker.vercel.app" };
const httpLocation = { protocol: "http:", host: "localhost:5000" };

describe("vehicle transport URL derivation", () => {
  it("uses relative same-origin paths when no env is configured", () => {
    expect(deriveVehiclesUrl({ env: {} })).toBe("/api/v2/vehicles");
    expect(deriveVehiclesWsUrl({ env: {}, location: httpsLocation })).toBe(
      "wss://cota-tracker.vercel.app/ws/v2/vehicles"
    );
    expect(deriveVehiclesWsUrl({ env: {}, location: httpLocation })).toBe(
      "ws://localhost:5000/ws/v2/vehicles"
    );
    expect(deriveVehiclesWsUrl({ env: {}, location: null })).toBe("");
  });

  it("derives REST and WS URLs from VITE_API_URL including trailing slashes", () => {
    const env = { VITE_API_URL: "https://cota-tracker-api.onrender.com/" };
    expect(deriveVehiclesUrl({ env })).toBe(
      "https://cota-tracker-api.onrender.com/api/v2/vehicles"
    );
    expect(deriveVehiclesWsUrl({ env, location: httpsLocation })).toBe(
      "wss://cota-tracker-api.onrender.com/ws/v2/vehicles"
    );
  });

  it("maps http API URLs to ws and https API URLs to wss", () => {
    expect(
      deriveVehiclesWsUrl({
        env: { VITE_API_URL: "http://localhost:5000" },
        location: httpsLocation,
      })
    ).toBe("ws://localhost:5000/ws/v2/vehicles");
    expect(
      deriveVehiclesWsUrl({
        env: { VITE_API_URL: "https://api.example.test" },
        location: httpLocation,
      })
    ).toBe("wss://api.example.test/ws/v2/vehicles");
  });

  it("keeps the API origin without path prefixes for the WebSocket URL", () => {
    const env = { VITE_API_URL: "https://api.example.test/proxy" };
    expect(deriveApiBase(env)).toBe("https://api.example.test/proxy");
    expect(deriveVehiclesUrl({ env })).toBe("https://api.example.test/proxy/api/v2/vehicles");
    expect(deriveVehiclesWsUrl({ env })).toBe("wss://api.example.test/ws/v2/vehicles");
  });

  it("prefers an explicit VITE_WS_URL and converts http(s) schemes", () => {
    expect(
      deriveVehiclesWsUrl({
        env: { VITE_API_URL: "https://api.example.test", VITE_WS_URL: "wss://ws.example.test/custom" },
        location: httpsLocation,
      })
    ).toBe("wss://ws.example.test/custom");
    expect(
      deriveVehiclesWsUrl({
        env: { VITE_WS_URL: "https://ws.example.test" },
        location: httpsLocation,
      })
    ).toBe("wss://ws.example.test/ws/v2/vehicles");
    expect(
      deriveVehiclesWsUrl({
        env: { VITE_WS_URL: "http://ws.example.test" },
        location: httpsLocation,
      })
    ).toBe("ws://ws.example.test/ws/v2/vehicles");
  });

  it("treats whitespace-only or root-only env values as unset", () => {
    expect(deriveVehiclesUrl({ env: { VITE_API_URL: "   " } })).toBe("/api/v2/vehicles");
    expect(deriveVehiclesUrl({ env: { VITE_API_URL: "/" } })).toBe("/api/v2/vehicles");
    expect(deriveApiBase({ VITE_API_URL: "/" })).toBe("");
  });
});

describe("live transport default endpoint wiring", () => {
  it("uses VITE_API_URL/VITE_WS_URL when env is configured", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.test/");
    vi.stubEnv("VITE_WS_URL", "");
    vi.resetModules();
    const { createLiveSource } = await import("../../client/src/transport/liveSource");
    const { FakeClock } = await import("./helpers/fakeClock");
    const { FakeVisibility, FakeWebSocket, flush, response, v1Payload } = await import(
      "./helpers/fakeLive"
    );
    const calls: string[] = [];
    FakeWebSocket.instances = [];
    const source = createLiveSource({
      clock: new FakeClock(10_000),
      visibility: new FakeVisibility(),
      fetchImpl: (async (url: string) => {
        calls.push(url);
        return response(v1Payload(10_000));
      }) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsubscribe = source.subscribe(() => {});
    await flush(5);
    expect(calls).toEqual(["https://api.example.test/api/v2/vehicles"]);
    expect(FakeWebSocket.instances[0].url).toBe("wss://api.example.test/ws/v2/vehicles");
    unsubscribe();
    vi.unstubAllEnvs();
  });

  it("uses VITE_WS_URL with the v2 vehicles path when its base has no path", async () => {
    vi.stubEnv("VITE_API_URL", "");
    vi.stubEnv("VITE_WS_URL", "https://ws.example.test");
    vi.resetModules();
    const { createLiveSource } = await import("../../client/src/transport/liveSource");
    const { FakeClock } = await import("./helpers/fakeClock");
    const { FakeVisibility, FakeWebSocket, response, v1Payload } = await import(
      "./helpers/fakeLive"
    );
    FakeWebSocket.instances = [];
    const source = createLiveSource({
      clock: new FakeClock(10_000),
      visibility: new FakeVisibility(),
      fetchImpl: (async () => response(v1Payload(10_000))) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsubscribe = source.subscribe(() => {});
    expect(FakeWebSocket.instances[0].url).toBe("wss://ws.example.test/ws/v2/vehicles");
    unsubscribe();
    vi.unstubAllEnvs();
  });

  it("falls back to same-origin relative URLs when env is unset", async () => {
    vi.stubEnv("VITE_API_URL", "");
    vi.stubEnv("VITE_WS_URL", "");
    vi.resetModules();
    const { createLiveSource } = await import("../../client/src/transport/liveSource");
    const { FakeClock } = await import("./helpers/fakeClock");
    const { FakeVisibility, FakeWebSocket, flush, response, v1Payload } = await import(
      "./helpers/fakeLive"
    );
    const calls: string[] = [];
    FakeWebSocket.instances = [];
    const source = createLiveSource({
      clock: new FakeClock(10_000),
      visibility: new FakeVisibility(),
      fetchImpl: (async (url: string) => {
        calls.push(url);
        return response(v1Payload(10_000));
      }) as unknown as typeof fetch,
      WebSocketImpl: FakeWebSocket as unknown as typeof WebSocket,
    });
    const unsubscribe = source.subscribe(() => {});
    await flush(5);
    expect(calls).toEqual(["/api/v2/vehicles"]);
    expect(FakeWebSocket.instances).toHaveLength(0);
    unsubscribe();
    vi.unstubAllEnvs();
  });
});
