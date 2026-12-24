import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapLibreMap } from "maplibre-gl";
import { ensureRouteContrast, routeContrastRatio } from "../../client/src/domain/routeColor";
import { setRouteLayers } from "../../client/src/map/overlayLayers";
import {
  CASING_LAYER_ID,
  CASING_SOURCE_ID,
  CORE_SOURCE_ID,
  OVERVIEW_SOURCE_ID,
  STOPS_LAYER_ID,
  STOPS_SOURCE_ID,
} from "../../client/src/map/routeLayerDefs";
import {
  makeNode,
  sourceFeatures,
  styledMap,
  type FakeMap,
  type FakeNode,
  type FakeListener,
} from "./helpers/fakeRouteMap";

interface MockPopup {
  options?: Record<string, unknown>;
  lngLat?: unknown;
  content?: FakeNode;
  map?: unknown;
}

const popupState = vi.hoisted(() => ({ instances: [] as MockPopup[] }));

vi.mock("maplibre-gl", () => {
  class Popup {
    options: Record<string, unknown>;
    lngLat?: unknown;
    content?: unknown;
    map?: unknown;
    constructor(options: Record<string, unknown> = {}) {
      this.options = options;
      popupState.instances.push(this as unknown as MockPopup);
    }
    setLngLat(value: unknown) {
      this.lngLat = value;
      return this;
    }
    setDOMContent(value: unknown) {
      this.content = value;
      return this;
    }
    addTo(map: unknown) {
      this.map = map;
      return this;
    }
    remove() {
      return this;
    }
  }
  return { Popup };
});

const selected = [
  {
    routeId: "003",
    routeColor: "00205B",
    routeName: "3",
    shapeId: "s-east",
    directionId: 0,
    points: [
      { lat: 39.96, lon: -83 },
      { lat: 39.97, lon: -83.01 },
    ],
  },
  {
    routeId: "003",
    routeColor: "00205B",
    routeName: "3",
    shapeId: "s-west",
    directionId: 1,
    points: [
      { lat: 39.95, lon: -83.02 },
      { lat: 39.94, lon: -83.03 },
    ],
  },
];

const overview = [
  {
    routeId: "001",
    routeColor: "AF272F",
    routeName: "1",
    shapeId: "s-other",
    directionId: 0,
    points: [
      { lat: 39.9, lon: -82.9 },
      { lat: 39.91, lon: -82.91 },
    ],
  },
];

const stops = [{ stopId: "S1", stopName: "Main St", lat: 39.96, lon: -83 }];

function paintOf(map: FakeMap, id: string): Record<string, unknown> {
  return map.getLayer(id)!.paint as Record<string, unknown>;
}

function clickStops(map: FakeMap, properties: Record<string, unknown>): void {
  const listeners = map.listeners.get(`click:${STOPS_LAYER_ID}`) ?? [];
  listeners[0]({
    lngLat: { lng: -83, lat: 39.96 },
    features: [{ properties }],
  });
}

beforeEach(() => {
  popupState.instances.length = 0;
  vi.stubGlobal("document", { createElement: (tag: string) => makeNode(tag) });
});

describe("setRouteLayers", () => {
  it("draws every selected shape and direction into both casing and core sources", () => {
    const map = styledMap("dark");
    setRouteLayers(map as unknown as MapLibreMap, {
      selected,
      overview,
      stops,
      stopColor: "00205B",
      theme: "dark",
    });
    const casing = sourceFeatures(map, CASING_SOURCE_ID);
    const core = sourceFeatures(map, CORE_SOURCE_ID);
    expect(casing).toHaveLength(2);
    expect(core).toHaveLength(2);
    expect(core.map((feature) => feature.properties.directionId)).toEqual([0, 1]);
    expect(core.map((feature) => feature.properties.routeId)).toEqual(["003", "003"]);
    expect(sourceFeatures(map, OVERVIEW_SOURCE_ID)).toHaveLength(1);
    const expected = ensureRouteContrast("00205B", "0d1015");
    expect(core[0].properties.color).toBe(expected);
    expect(casing[0].properties.color).toBe(expected);
    expect(routeContrastRatio(expected, "0d1015")).toBeGreaterThanOrEqual(3);
  });

  it("draws stops with a contrast-safe route color", () => {
    const map = styledMap("light");
    setRouteLayers(map as unknown as MapLibreMap, {
      selected,
      overview: [],
      stops,
      stopColor: "00205B",
      theme: "light",
    });
    const features = sourceFeatures(map, STOPS_SOURCE_ID);
    expect(features).toHaveLength(1);
    expect(features[0].properties).toEqual({
      color: ensureRouteContrast("00205B", "eef0f3"),
      stopId: "S1",
      stopName: "Main St",
    });
    expect(features[0].geometry).toEqual({ type: "Point", coordinates: [-83, 39.96] });
    expect(routeContrastRatio(features[0].properties.color, "eef0f3")).toBeGreaterThanOrEqual(3);
  });

  it("binds stop click, pointer cursor and opens a popup once per map", () => {
    const map = styledMap("light");
    const data = {
      selected,
      overview,
      stops,
      stopColor: "00205B",
      theme: "light" as const,
    };
    setRouteLayers(map as unknown as MapLibreMap, data);
    setRouteLayers(map as unknown as MapLibreMap, data);

    const clickListeners = map.listeners.get(`click:${STOPS_LAYER_ID}`) ?? [];
    expect(clickListeners).toHaveLength(1);

    const enter: FakeListener | undefined = map.listeners.get(`mouseenter:${STOPS_LAYER_ID}`)?.[0];
    const leave: FakeListener | undefined = map.listeners.get(`mouseleave:${STOPS_LAYER_ID}`)?.[0];
    enter?.({});
    expect(map.canvas.style.cursor).toBe("pointer");
    leave?.({});
    expect(map.canvas.style.cursor).toBe("");

    clickStops(map, { stopId: "S1", stopName: "Main St" });
    expect(popupState.instances).toHaveLength(1);
    const popup = popupState.instances[0];
    expect(popup.options).toMatchObject({ closeOnClick: true, focusAfterOpen: false });
    expect(popup.lngLat).toEqual({ lng: -83, lat: 39.96 });
    expect(popup.map).toBe(map);
    expect(popup.content?.className).toBe("map-popup map-popup-stop");
    expect(popup.content?.children[0].textContent).toBe("Main St");
    expect(popup.content?.children[1].textContent).toBe("Stop S1");
  });

  it("ignores clicks on features without stop properties", () => {
    const map = styledMap("light");
    setRouteLayers(map as unknown as MapLibreMap, {
      selected,
      overview: [],
      stops,
      stopColor: "00205B",
      theme: "light",
    });
    clickStops(map, { routeId: "003" });
    expect(popupState.instances).toHaveLength(0);
  });

  it("re-adds sources and layers after a theme style swap wipes the style", () => {
    const map = styledMap("light");
    setRouteLayers(map as unknown as MapLibreMap, {
      selected,
      overview: [],
      stops,
      stopColor: "00205B",
      theme: "light",
    });
    map.sources.clear();
    map.layers.clear();
    setRouteLayers(map as unknown as MapLibreMap, {
      selected,
      overview: [],
      stops,
      stopColor: "00205B",
      theme: "dark",
    });
    expect(map.sources.size).toBe(4);
    expect(map.layers.size).toBe(4);
    expect(paintOf(map, CASING_LAYER_ID)["line-color"]).toBe("#0b0d10");
    expect(sourceFeatures(map, CORE_SOURCE_ID)).toHaveLength(2);
  });
});
