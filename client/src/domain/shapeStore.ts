import type { ShapeBundleV2, ShapeGeometryV2 } from "@shared/contract";
import { prepareShape, type PreparedShape } from "./shape";

export interface ShapeStore {
  get(shapeId: string | null): PreparedShape | null;
  has(shapeId: string | null): boolean;
  setShapes(source: ShapeSource | null): void;
  size(): number;
}

export type ShapeSource = ShapeBundleV2 | Record<string, ShapeGeometryV2>;

function isBundle(source: ShapeSource): source is ShapeBundleV2 {
  return (
    typeof (source as ShapeBundleV2).shapes === "object" &&
    (source as ShapeBundleV2).shapes !== null
  );
}

function geometriesOf(source: ShapeSource | null): Record<string, ShapeGeometryV2> {
  if (!source) return {};
  if (isBundle(source) && typeof (source as ShapeBundleV2).v === "number") {
    return source.shapes;
  }
  return source as Record<string, ShapeGeometryV2>;
}

/** Lazily prepares a shape bundle or geometry map into metre-indexed polylines. */
export function createShapeStore(source: ShapeSource | null = null): ShapeStore {
  let shapes = geometriesOf(source);
  const cache = new Map<string, PreparedShape | null>();

  const get = (shapeId: string | null): PreparedShape | null => {
    if (!shapeId) return null;
    if (cache.has(shapeId)) return cache.get(shapeId) ?? null;
    const geometry = shapes[shapeId];
    const prepared = geometry ? prepareShape(geometry) : null;
    cache.set(shapeId, prepared);
    return prepared;
  };

  return {
    get,
    has: (shapeId) => Boolean(shapeId && shapes[shapeId]),
    setShapes(next) {
      shapes = geometriesOf(next);
      cache.clear();
    },
    size: () => cache.size,
  };
}

/** Prepares only usable shapes; malformed geometries are dropped so callers fall back to GPS. */
export function prepareShapes(
  shapes: Record<string, ShapeGeometryV2> | null | undefined
): Record<string, PreparedShape> {
  const out: Record<string, PreparedShape> = {};
  if (!shapes) return out;
  for (const [shapeId, geometry] of Object.entries(shapes)) {
    const prepared = prepareShape(geometry);
    if (prepared) out[shapeId] = prepared;
  }
  return out;
}
