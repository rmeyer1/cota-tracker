import { describe, expect, it, vi } from "vitest";
import type { MapLibreMap } from "maplibre-gl";
import { createFollowController } from "../../client/src/map/followController";

interface ViewOptions {
  center?: [number, number];
  zoom?: number;
  pitch?: number;
  duration?: number;
}

interface CameraState {
  center: { lng: number; lat: number };
  zoom: number;
  pitch: number;
}

function applyState(camera: CameraState, view: ViewOptions): void {
  if (view.center) camera.center = { lng: view.center[0], lat: view.center[1] };
  if (typeof view.zoom === "number") camera.zoom = view.zoom;
  if (typeof view.pitch === "number") camera.pitch = view.pitch;
}

function createMap(initial: Partial<{ center: [number, number]; zoom: number; pitch: number }> = {}) {
  const camera: CameraState = {
    center: { lng: initial.center?.[0] ?? -83, lat: initial.center?.[1] ?? 39.96 },
    zoom: initial.zoom ?? 13,
    pitch: initial.pitch ?? 0,
  };
  let deferPitchEase = false;
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const apply = (view: ViewOptions) => applyState(camera, view);
  const jumpTo = vi.fn((view: ViewOptions) => apply(view));
  const easeTo = vi.fn((view: ViewOptions) => {
    applyState(camera, { center: view.center, zoom: view.zoom });
    if (typeof view.pitch === "number" && !deferPitchEase) camera.pitch = view.pitch;
  });
  const map = {
    getCanvas: () => ({ clientWidth: 390, clientHeight: 664, width: 390, height: 664 }),
    getCenter: () => camera.center,
    getZoom: () => camera.zoom,
    getPitch: () => camera.pitch,
    project: () => ({ x: 195, y: 332 }),
    jumpTo,
    easeTo,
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
    camera,
    jumpTo,
    easeTo,
    emit: (type: string, event: unknown = {}) => {
      for (const listener of listeners.get(type) ?? []) listener(event);
    },
    moveCamera(next: Partial<{ center: [number, number]; zoom: number; pitch: number }>) {
      applyState(camera, next);
    },
    deferPitchEase(enabled: boolean) {
      deferPitchEase = enabled;
    },
  };
}

function startFollow() {
  const context = createMap();
  const onUserPan = vi.fn();
  const controller = createFollowController(context.map, onUserPan);
  controller.start({ lon: -82.99, lat: 40.01 });
  expect(context.camera.pitch).toBe(55);
  return { ...context, controller, onUserPan };
}

describe("follow pitch restore", () => {
  it("eases pitch back to flat after a drag exit and keeps the dragged center and zoom", () => {
    const ctx = startFollow();
    ctx.emit("movestart", { originalEvent: { type: "touchstart" } });
    expect(ctx.controller.isFollowing()).toBe(false);
    expect(ctx.onUserPan).toHaveBeenCalledTimes(1);

    ctx.moveCamera({ center: [-82.95, 40.03], zoom: 15.8 });
    ctx.emit("moveend", { originalEvent: { type: "touchend" } });

    expect(ctx.easeTo).toHaveBeenCalledTimes(1);
    expect(ctx.easeTo).toHaveBeenCalledWith({ pitch: 0, duration: 500 });
    expect(ctx.camera.pitch).toBe(0);
    expect(ctx.camera.center).toEqual({ lng: -82.95, lat: 40.03 });
    expect(ctx.camera.zoom).toBe(15.8);
    expect(ctx.jumpTo).toHaveBeenCalledTimes(1);
  });

  it("eases pitch back after a pinch exit while keeping the pinched zoom", () => {
    const ctx = startFollow();
    const followCenter = { ...ctx.camera.center };
    ctx.emit("movestart", { originalEvent: { type: "touchmove", touches: 2 } });
    ctx.moveCamera({ center: [-82.985, 40.005], zoom: 17.1 });
    ctx.emit("moveend", { originalEvent: { type: "touchend" } });

    expect(ctx.easeTo).toHaveBeenCalledWith({ pitch: 0, duration: 500 });
    expect(ctx.camera.pitch).toBe(0);
    expect(ctx.camera.zoom).toBe(17.1);
    expect(ctx.camera.center).not.toEqual(followCenter);
    expect(ctx.jumpTo).toHaveBeenCalledTimes(1);
  });

  it("normalizes a follow-pitch residue so control exit restores flat", () => {
    const ctx = createMap({ pitch: 55 });
    const controller = createFollowController(ctx.map, vi.fn());
    controller.start({ lon: -82.99, lat: 40.01 });
    expect(ctx.camera.pitch).toBe(55);

    controller.exit();
    expect(ctx.easeTo).toHaveBeenCalledWith({
      center: [-83, 39.96],
      zoom: 13,
      pitch: 0,
      duration: 500,
    });
    expect(ctx.camera.pitch).toBe(0);
  });
});

describe("follow exit restore", () => {
  it("keeps a genuine pre-follow pitch when follow exits via a control", () => {
    const ctx = createMap({ pitch: 20 });
    const controller = createFollowController(ctx.map, vi.fn());
    controller.start({ lon: -82.99, lat: 40.01 });
    expect(ctx.camera.pitch).toBe(55);

    controller.exit();
    expect(ctx.easeTo).toHaveBeenCalledWith({
      center: [-83, 39.96],
      zoom: 13,
      pitch: 20,
      duration: 500,
    });
    expect(ctx.camera.pitch).toBe(20);
  });

  it("finishes pitch restore when a programmatic move interrupts the control-exit ease", () => {
    const ctx = startFollow();
    ctx.deferPitchEase(true);
    ctx.controller.exit();
    expect(ctx.easeTo).toHaveBeenCalledWith({
      center: [-83, 39.96],
      zoom: 13,
      pitch: 0,
      duration: 500,
    });

    ctx.moveCamera({ center: [-82.995, 39.97], zoom: 14, pitch: 32 });
    ctx.emit("movestart", {});
    ctx.emit("moveend", {});
    expect(ctx.jumpTo).toHaveBeenLastCalledWith({ pitch: 0 });
    expect(ctx.camera.pitch).toBe(0);

    ctx.moveCamera({ center: [-82.9, 39.9], zoom: 16 });
    expect(ctx.camera.center).toEqual({ lng: -82.9, lat: 39.9 });
    expect(ctx.camera.zoom).toBe(16);
    expect(ctx.easeTo).toHaveBeenCalledTimes(1);
    expect(ctx.jumpTo).toHaveBeenCalledTimes(2);
  });
});

describe("follow control exit stability", () => {
  it("ignores later programmatic moves after a control exit", () => {
    const ctx = startFollow();
    ctx.controller.exit();
    const easeCalls = ctx.easeTo.mock.calls.length;
    const jumpCalls = ctx.jumpTo.mock.calls.length;

    ctx.emit("movestart", {});
    ctx.moveCamera({ center: [-82.9, 39.9], zoom: 16, pitch: 0 });
    ctx.emit("moveend", {});

    expect(ctx.onUserPan).not.toHaveBeenCalled();
    expect(ctx.controller.isFollowing()).toBe(false);
    expect(ctx.easeTo).toHaveBeenCalledTimes(easeCalls);
    expect(ctx.jumpTo).toHaveBeenCalledTimes(jumpCalls);
    expect(ctx.camera.pitch).toBe(0);
    expect(ctx.camera.center).toEqual({ lng: -82.9, lat: 39.9 });
  });

});

describe("follow restart before pitch restore finishes", () => {
  it("saves the pending flat pitch when follow restarts before the pitch ease finishes", () => {
    const ctx = startFollow();
    ctx.deferPitchEase(true);
    ctx.emit("movestart", { originalEvent: { type: "touchstart" } });
    ctx.moveCamera({ center: [-82.96, 40.02], zoom: 15.5 });
    ctx.emit("moveend", { originalEvent: { type: "touchend" } });
    expect(ctx.easeTo).toHaveBeenCalledWith({ pitch: 0, duration: 500 });

    ctx.moveCamera({ center: [-82.98, 39.99], pitch: 30 });
    ctx.controller.start({ lon: -82.97, lat: 40.0 });
    expect(ctx.camera.pitch).toBe(55);

    ctx.controller.exit();
    expect(ctx.easeTo).toHaveBeenLastCalledWith({
      center: [-82.98, 39.99],
      zoom: 15.5,
      pitch: 0,
      duration: 500,
    });
  });
});
