import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapLibreMap } from "maplibre-gl";
import { createVehicleLayer } from "../../client/src/map/vehicleLayer";
import { makeFix, makeSnapshot } from "../domain/helpers";

interface ViewOptions {
  center?: [number, number];
  zoom?: number;
  pitch?: number;
  duration?: number;
}

function createLayerMap() {
  const camera = { center: { lng: -83, lat: 39.96 }, zoom: 13, pitch: 0 };
  const images = new Map<string, unknown>();
  const layers = new Map<string, unknown>();
  const source = { setData: vi.fn() };
  const apply = (view: ViewOptions) => {
    if (view.center) camera.center = { lng: view.center[0], lat: view.center[1] };
    if (typeof view.zoom === "number") camera.zoom = view.zoom;
    if (typeof view.pitch === "number") camera.pitch = view.pitch;
  };
  const jumpTo = vi.fn(apply);
  const easeTo = vi.fn(apply);
  const map = {
    getCanvas: () => ({ clientWidth: 390, clientHeight: 664, width: 390, height: 664 }),
    getCenter: () => camera.center,
    getZoom: () => camera.zoom,
    getPitch: () => camera.pitch,
    project: () => ({ x: 195, y: 332 }),
    jumpTo,
    easeTo,
    hasImage: (id: string) => images.has(id),
    addImage: (id: string, image: unknown) => images.set(id, image),
    getSource: (id: string) => (id === "cota-vehicles" ? source : undefined),
    addSource: vi.fn(),
    getLayer: (id: string) => layers.get(id),
    addLayer: (layer: { id: string }) => layers.set(layer.id, layer),
    moveLayer: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  };
  return { map: map as unknown as MapLibreMap, camera, jumpTo, easeTo };
}

function stubAnimationFrames() {
  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    queue.push(callback);
    return queue.length;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  return {
    step(timestamp: number) {
      const callback = queue.shift();
      if (!callback) throw new Error("no animation frame queued");
      callback(timestamp);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("vehicle layer follow exits", () => {
  it("restores flat pitch and reports exit when the followed vehicle disappears", () => {
    const frames = stubAnimationFrames();
    const { map, camera, jumpTo, easeTo } = createLayerMap();
    const onFollowExit = vi.fn();
    const layer = createVehicleLayer(map, { theme: "light", onFollowExit });
    const now = Date.now();
    const fix = makeFix({
      id: "bus-1",
      lat: 40.01,
      lon: -82.99,
      timestamp: Math.floor(now / 1000),
      speed: 0,
    });

    layer.updateSnapshot(makeSnapshot([fix], now));
    frames.step(now + 10);
    layer.setFollowVehicle("bus-1");
    expect(jumpTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ pitch: 55, zoom: 15.5 })
    );
    expect(camera.pitch).toBe(55);

    layer.updateSnapshot(makeSnapshot([], now + 30_000));
    expect(easeTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ pitch: 0, duration: 500 })
    );
    expect(camera.pitch).toBe(0);
    expect(onFollowExit).toHaveBeenCalledTimes(1);
    layer.destroy();
  });
});

describe("vehicle layer follow switching", () => {
  it("restores flat pitch after switching the followed vehicle and exiting", () => {
    const frames = stubAnimationFrames();
    const { map, camera, easeTo } = createLayerMap();
    const layer = createVehicleLayer(map, { theme: "light" });
    const now = Date.now();
    const timestamp = Math.floor(now / 1000);
    const first = makeFix({ id: "bus-a", lat: 40.01, lon: -82.99, timestamp, speed: 0 });
    const second = makeFix({ id: "bus-b", lat: 40.02, lon: -82.98, timestamp, speed: 0 });

    layer.updateSnapshot(makeSnapshot([first, second], now));
    frames.step(now + 10);
    layer.setFollowVehicle("bus-a");
    expect(camera.pitch).toBe(55);

    layer.setFollowVehicle("bus-b");
    expect(camera.pitch).toBe(55);
    expect(camera.center).toEqual({ lng: -82.98, lat: 40.02 });

    layer.setFollowVehicle(null);
    expect(easeTo).toHaveBeenLastCalledWith({
      center: [-83, 39.96],
      zoom: 13,
      pitch: 0,
      duration: 500,
    });
    expect(camera.pitch).toBe(0);
    layer.destroy();
  });
});
