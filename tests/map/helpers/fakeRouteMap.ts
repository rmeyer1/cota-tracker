import type { MapLibreMap } from "maplibre-gl";
import { ensureLayerSources, ensureLayerStyles } from "../../../client/src/map/routeLayerDefs";

export interface FakeNode {
  tag: string;
  className: string;
  textContent: string;
  children: FakeNode[];
  appendChild(child: FakeNode): void;
}

export function makeNode(tag: string): FakeNode {
  return {
    tag,
    className: "",
    textContent: "",
    children: [],
    appendChild(child: FakeNode) {
      this.children.push(child);
    },
  };
}

export interface FakeSource {
  id: string;
  data: unknown;
  setData(data: unknown): void;
}

export type FakeListener = (event: unknown) => void;

export interface FakeMap {
  sources: Map<string, FakeSource>;
  layers: Map<string, Record<string, unknown>>;
  listeners: Map<string, FakeListener[]>;
  canvas: { style: { cursor: string } };
  getSource(id: string): FakeSource | undefined;
  addSource(id: string, spec: { data: unknown }): void;
  getLayer(id: string): Record<string, unknown> | undefined;
  addLayer(layer: Record<string, unknown>): void;
  setPaintProperty(id: string, prop: string, value: unknown): void;
  on(type: string, layerId: string, listener: FakeListener): void;
  getCanvas(): { style: { cursor: string } };
}

export function createFakeMap(): FakeMap {
  const sources = new Map<string, FakeSource>();
  const layers = new Map<string, Record<string, unknown>>();
  const listeners = new Map<string, FakeListener[]>();
  const canvas = { style: { cursor: "" } };
  return {
    sources,
    layers,
    listeners,
    canvas,
    getSource: (id) => sources.get(id),
    addSource: (id, spec) => {
      const source: FakeSource = {
        id,
        data: spec.data,
        setData(data) {
          this.data = data;
        },
      };
      sources.set(id, source);
    },
    getLayer: (id) => layers.get(id),
    addLayer: (layer) => layers.set(layer.id as string, layer),
    setPaintProperty: (id, prop, value) => {
      const layer = layers.get(id);
      if (!layer) return;
      (layer.paint as Record<string, unknown>)[prop] = value;
    },
    on: (type, layerId, listener) => {
      const key = `${type}:${layerId}`;
      const existing = listeners.get(key) ?? [];
      existing.push(listener);
      listeners.set(key, existing);
    },
    getCanvas: () => canvas,
  };
}

export function sourceFeatures(map: FakeMap, id: string): Array<Record<string, any>> {
  const data = map.getSource(id)?.data as { features: Array<Record<string, any>> };
  return data.features;
}

export function styledMap(theme: "light" | "dark"): FakeMap {
  const map = createFakeMap();
  ensureLayerSources(map as unknown as MapLibreMap);
  ensureLayerStyles(map as unknown as MapLibreMap, theme);
  return map;
}
