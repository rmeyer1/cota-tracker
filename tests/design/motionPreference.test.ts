import { describe, expect, it, vi } from "vitest";
import {
  effectiveDuration,
  shouldAnimateCamera,
} from "../../client/src/domain/motionPreference";
import { createCameraControls } from "../../client/src/map/cameraControls";

describe("reduced-motion preference", () => {
  it("collapses durations to zero when reduced motion is requested", () => {
    expect(effectiveDuration(800, true)).toBe(0);
    expect(effectiveDuration(800, false)).toBe(800);
    expect(effectiveDuration(-5, false)).toBe(0);
  });

  it("disables animated camera operations under reduced motion", () => {
    expect(shouldAnimateCamera(true)).toBe(false);
    expect(shouldAnimateCamera(false)).toBe(true);
  });

  it("passes zero duration to zoom and flyTo under reduced motion", () => {
    const map = { zoomIn: vi.fn(), zoomOut: vi.fn(), flyTo: vi.fn() };
    const controls = createCameraControls(
      map,
      () => ({ latitude: 39.96, longitude: -83 }),
      { isReducedMotion: () => true }
    );
    controls.zoomIn();
    controls.zoomOut();
    controls.recenter();
    controls.focus(40, -83, 16);
    expect(map.zoomIn).toHaveBeenCalledWith({ duration: 0 });
    expect(map.zoomOut).toHaveBeenCalledWith({ duration: 0 });
    expect(map.flyTo).toHaveBeenLastCalledWith({ center: [-83, 40], zoom: 16, duration: 0 });
  });
});
