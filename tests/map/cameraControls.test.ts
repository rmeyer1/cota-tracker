import { describe, expect, it, vi } from "vitest";
import { createCameraControls } from "../../client/src/map/cameraControls";

function fakeMap() {
  return {
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    flyTo: vi.fn(),
  };
}

describe("camera controls", () => {
  it("zooms in and out", () => {
    const map = fakeMap();
    const controls = createCameraControls(map, () => null);
    controls.zoomIn();
    controls.zoomOut();
    expect(map.zoomIn).toHaveBeenCalledWith({ duration: 200 });
    expect(map.zoomOut).toHaveBeenCalledWith({ duration: 200 });
  });

  it("recenters on the current user location in [lon, lat] order", () => {
    const map = fakeMap();
    const controls = createCameraControls(map, () => ({
      latitude: 39.9612,
      longitude: -82.9988,
    }));
    controls.recenter();
    expect(map.flyTo).toHaveBeenCalledWith({
      center: [-82.9988, 39.9612],
      zoom: 15,
      duration: 800,
    });
  });

  it("does nothing when the user location is unavailable", () => {
    const map = fakeMap();
    const controls = createCameraControls(map, () => null);
    controls.recenter();
    expect(map.flyTo).not.toHaveBeenCalled();
  });
});
