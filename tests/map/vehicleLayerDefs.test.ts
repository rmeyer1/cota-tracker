import { describe, expect, it } from "vitest";
import type { MapLibreMap } from "maplibre-gl";
import {
  ensureVehicleLayerStyles,
  VEHICLE_HALO_LAYER_ID,
  VEHICLE_ICON_ID,
  VEHICLE_LAYER_ID,
  VEHICLE_SOURCE_ID,
} from "../../client/src/map/vehicleLayerDefs";
import { createBusPuckImage, puckSdfDistance } from "../../client/src/map/vehicleIcon";

interface FakeLayerMap {
  images: Map<string, { image: unknown; options: unknown }>;
  sources: Map<string, unknown>;
  layers: Map<string, Record<string, any>>;
  order: string[];
  hasImage(id: string): boolean;
  addImage(id: string, image: unknown, options: unknown): void;
  getSource(id: string): unknown;
  addSource(id: string, spec: unknown): void;
  getLayer(id: string): Record<string, any> | undefined;
  addLayer(layer: Record<string, any>): void;
  moveLayer(id: string): void;
}

function fakeMap(): FakeLayerMap {
  const images = new Map<string, { image: unknown; options: unknown }>();
  const sources = new Map<string, unknown>();
  const layers = new Map<string, Record<string, any>>();
  const order: string[] = [];
  return {
    images,
    sources,
    layers,
    order,
    hasImage: (id) => images.has(id),
    addImage: (id, image, options) => images.set(id, { image, options }),
    getSource: (id) => sources.get(id),
    addSource: (id, spec) => sources.set(id, spec),
    getLayer: (id) => layers.get(id),
    addLayer: (layer) => {
      layers.set(layer.id, layer);
      order.push(layer.id);
    },
    moveLayer: (id) => {
      const index = order.indexOf(id);
      if (index >= 0) order.splice(index, 1);
      order.push(id);
    },
  };
}

describe("GPU vehicle layer definitions", () => {
  it("registers the SDF bus puck, one GeoJSON source, halo and rotating symbol layers", () => {
    const map = fakeMap();
    ensureVehicleLayerStyles(map as unknown as MapLibreMap);
    const image = map.images.get(VEHICLE_ICON_ID)!;
    expect(image.options).toMatchObject({ sdf: true, pixelRatio: 1 });
    expect(map.sources.has(VEHICLE_SOURCE_ID)).toBe(true);
    const symbol = map.layers.get(VEHICLE_LAYER_ID)!;
    expect(symbol.type).toBe("symbol");
    expect(symbol.layout["icon-image"]).toBe(VEHICLE_ICON_ID);
    expect(symbol.layout["icon-rotate"]).toEqual(["get", "heading"]);
    expect(symbol.layout["icon-rotation-alignment"]).toBe("map");
    expect(symbol.layout["icon-allow-overlap"]).toBe(true);
    expect(symbol.layout["symbol-sort-key"]).toEqual(["get", "selected"]);
    expect(symbol.paint["icon-color"]).toEqual(["get", "color"]);
    expect(JSON.stringify(symbol.paint["icon-opacity"])).toContain("dimmed");
    const halo = map.layers.get(VEHICLE_HALO_LAYER_ID)!;
    expect(halo.type).toBe("circle");
    expect(halo.filter).toEqual(["==", ["get", "selected"], 1]);
    expect(map.order).toEqual([VEHICLE_HALO_LAYER_ID, VEHICLE_LAYER_ID]);
  });

  it("is idempotent and re-raises vehicle layers above route layers after a style swap", () => {
    const map = fakeMap();
    ensureVehicleLayerStyles(map as unknown as MapLibreMap);
    map.layers.set("cota-route-core-line", { id: "cota-route-core-line" });
    map.order.push("cota-route-core-line");
    ensureVehicleLayerStyles(map as unknown as MapLibreMap);
    expect(map.images.size).toBe(1);
    expect(map.sources.size).toBe(1);
    expect(map.layers.size).toBe(3);
    expect(map.order.slice(-2)).toEqual([VEHICLE_HALO_LAYER_ID, VEHICLE_LAYER_ID]);
  });

  it("encodes a directional puck whose nose points up and body is solid", () => {
    const image = createBusPuckImage();
    expect(image.width).toBe(32);
    expect(image.height).toBe(32);
    expect(image.data).toHaveLength(32 * 32 * 4);
    const alphaAt = (x: number, y: number) => image.data[(y * 32 + x) * 4 + 3];
    expect(puckSdfDistance(16, 18.5)).toBeLessThan(0);
    expect(alphaAt(16, 18)).toBeGreaterThan(200);
    expect(alphaAt(16, 5)).toBeGreaterThan(alphaAt(16, 1));
    expect(alphaAt(1, 1)).toBeLessThan(200);
  });
});
