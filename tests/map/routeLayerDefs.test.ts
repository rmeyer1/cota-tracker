import { describe, expect, it } from "vitest";
import type { MapLibreMap } from "maplibre-gl";
import {
  applyLayerTheme,
  CASING_LAYER_ID,
  CASING_SOURCE_ID,
  CORE_LAYER_ID,
  CORE_SOURCE_ID,
  ensureLayerSources,
  ensureLayerStyles,
  OVERVIEW_LAYER_ID,
  OVERVIEW_SOURCE_ID,
  STOPS_LAYER_ID,
  STOPS_SOURCE_ID,
} from "../../client/src/map/routeLayerDefs";
import { styledMap } from "./helpers/fakeRouteMap";

function paintOf(map: ReturnType<typeof styledMap>, id: string): Record<string, unknown> {
  return map.getLayer(id)!.paint as Record<string, unknown>;
}

describe("route layer definitions", () => {
  it("adds overview, casing, core and stop layers with design-token widths", () => {
    const map = styledMap("light");
    expect([...map.sources.keys()]).toEqual([
      OVERVIEW_SOURCE_ID,
      CASING_SOURCE_ID,
      CORE_SOURCE_ID,
      STOPS_SOURCE_ID,
    ]);
    expect(map.getLayer(OVERVIEW_LAYER_ID)!.type).toBe("line");
    expect(paintOf(map, OVERVIEW_LAYER_ID)["line-width"]).toBe(2);
    expect(paintOf(map, OVERVIEW_LAYER_ID)["line-opacity"]).toBe(0.22);
    expect(map.getLayer(CASING_LAYER_ID)!.type).toBe("line");
    expect(paintOf(map, CASING_LAYER_ID)["line-width"]).toBe(8);
    expect(paintOf(map, CASING_LAYER_ID)["line-color"]).toBe("#16181c");
    expect(map.getLayer(CORE_LAYER_ID)!.type).toBe("line");
    expect(paintOf(map, CORE_LAYER_ID)["line-width"]).toBe(5);
    expect(paintOf(map, CORE_LAYER_ID)["line-color"]).toEqual([
      "coalesce",
      ["get", "color"],
      "#2563eb",
    ]);
    expect(map.getLayer(STOPS_LAYER_ID)!.type).toBe("circle");
    expect(map.getLayer(STOPS_LAYER_ID)!.minzoom).toBe(14);
    expect(paintOf(map, STOPS_LAYER_ID)["circle-radius"]).toBe(5);
    expect(paintOf(map, STOPS_LAYER_ID)["circle-stroke-color"]).toBe("#16181c");
  });

  it("is idempotent when re-applied to an existing style", () => {
    const map = styledMap("light");
    ensureLayerSources(map as unknown as MapLibreMap);
    ensureLayerStyles(map as unknown as MapLibreMap, "light");
    expect(map.sources.size).toBe(4);
    expect(map.layers.size).toBe(4);
  });

  it("updates casing and stop ring colors for each theme", () => {
    const map = styledMap("light");
    applyLayerTheme(map as unknown as MapLibreMap, "dark");
    expect(paintOf(map, CASING_LAYER_ID)["line-color"]).toBe("#0b0d10");
    expect(paintOf(map, STOPS_LAYER_ID)["circle-stroke-color"]).toBe("#eceef1");
  });

  it("uses dark surface contrast for the dark theme on the route core", () => {
    const map = styledMap("dark");
    expect(paintOf(map, CASING_LAYER_ID)["line-color"]).toBe("#0b0d10");
    const stops = paintOf(map, STOPS_LAYER_ID);
    expect(stops["circle-stroke-color"]).toBe("#eceef1");
    expect(stops["circle-color"]).toEqual(["coalesce", ["get", "color"], "#2563eb"]);
  });
});
