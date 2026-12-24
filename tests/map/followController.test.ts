import { describe, expect, it, vi } from "vitest";
import type { MapLibreMap } from "maplibre-gl";
import { createFollowController } from "../../client/src/map/followController";

function fakeMap() {
  let center = { lng: -83, lat: 39.96 };
  let zoom = 13;
  let pitch = 0;
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const map = {
    getCanvas: () => ({ clientWidth: 390, clientHeight: 664, width: 390, height: 664 }),
    getCenter: () => center,
    getZoom: () => zoom,
    getPitch: () => pitch,
    project: () => ({ x: 195, y: 332 }),
    jumpTo: vi.fn((view: { center?: [number, number]; zoom?: number; pitch?: number }) => {
      if (view.center) center = { lng: view.center[0], lat: view.center[1] };
      if (typeof view.zoom === "number") zoom = view.zoom;
      if (typeof view.pitch === "number") pitch = view.pitch;
    }),
    easeTo: vi.fn((view: { center?: [number, number]; zoom?: number; pitch?: number }) => {
      if (view.center) center = { lng: view.center[0], lat: view.center[1] };
      if (typeof view.zoom === "number") zoom = view.zoom;
      if (typeof view.pitch === "number") pitch = view.pitch;
    }),
    on: (type: string, listener: (event: unknown) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    off: (type: string, listener: (event: unknown) => void) => {
      listeners.set(
        type,
        (listeners.get(type) ?? []).filter((candidate) => candidate !== listener)
      );
    },
  };
  return {
    map: map as unknown as MapLibreMap,
    raw: map,
    emitMoveStart: (event: unknown) => {
      for (const listener of listeners.get("movestart") ?? []) listener(event);
    },
  };
}

describe("follow controller", () => {
  it("restores the pre-follow camera when follow exits via a control", () => {
    const { map, raw } = fakeMap();
    const onUserPan = vi.fn();
    const controller = createFollowController(map, onUserPan);
    controller.start({ lon: -82.99, lat: 40.01 });
    expect(controller.isFollowing()).toBe(true);
    expect(raw.jumpTo).toHaveBeenLastCalledWith({
      center: [-82.99, 40.01],
      zoom: 15.5,
      pitch: 55,
    });

    controller.exit();
    expect(controller.isFollowing()).toBe(false);
    expect(raw.easeTo).toHaveBeenCalledWith({
      center: [-83, 39.96],
      zoom: 13,
      pitch: 0,
      duration: 500,
    });
    expect(raw.getCenter()).toEqual({ lng: -83, lat: 39.96 });
    expect(raw.getPitch()).toBe(0);
    expect(onUserPan).not.toHaveBeenCalled();
  });

  it("uses no restore animation under reduced motion", () => {
    const { map, raw } = fakeMap();
    const controller = createFollowController(map, vi.fn(), () => true);
    controller.start({ lon: -82.99, lat: 40.01 });
    controller.exit();
    expect(raw.easeTo).toHaveBeenCalledWith(expect.objectContaining({ duration: 0 }));
  });

  it("hands the camera back without restoring after a user gesture", () => {
    const { map, raw, emitMoveStart } = fakeMap();
    const onUserPan = vi.fn();
    const controller = createFollowController(map, onUserPan);
    controller.start({ lon: -82.99, lat: 40.01 });
    emitMoveStart({ originalEvent: {} });
    expect(controller.isFollowing()).toBe(false);
    expect(onUserPan).toHaveBeenCalledTimes(1);
    controller.exit();
    expect(raw.easeTo).not.toHaveBeenCalled();
  });

  it("does not restore when stopping silently for destroy", () => {
    const { map, raw } = fakeMap();
    const controller = createFollowController(map, vi.fn());
    controller.start({ lon: -82.99, lat: 40.01 });
    controller.destroy();
    expect(controller.isFollowing()).toBe(false);
    expect(raw.easeTo).not.toHaveBeenCalled();
  });
});
