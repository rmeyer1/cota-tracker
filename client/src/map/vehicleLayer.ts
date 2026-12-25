import type { GeoJSONSource, MapLibreMap } from "maplibre-gl";
import type { VehiclesSnapshotV2 } from "@shared/contract";
import { MAP_SURFACE_HEX } from "@/config/mapLayers";
import { createMotionEngine, type MotionEngine } from "@/domain/motionEngine";
import type { TrackSample } from "@/domain/motionTypes";
import type { ShapeSource } from "@/domain/shapeStore";
import {
  buildVehicleFeatures,
  type VehicleFeatureCollection,
} from "@/domain/vehicleFeatures";
import { createFollowController } from "./followController";
import {
  ensureVehicleLayerStyles,
  VEHICLE_SOURCE_ID,
} from "./vehicleLayerDefs";
import {
  bindVehicleLayerInteractions,
  contrastColors,
  sameCollection,
} from "./vehicleLayerHelpers";
import type { MapTheme } from "./types";

export interface VehicleLayerOptions {
  theme: MapTheme;
  shapes?: ShapeSource | null;
  onVehicleClick?: (vehicleId: string) => void;
  onFollowExit?: () => void;
}

export interface VehiclePresentationState {
  theme: MapTheme;
  routeColorMap: ReadonlyMap<string, string>;
  selectedRouteIds: readonly string[];
  selectedVehicleId: string | null;
}

export interface VehicleLayer {
  updateSnapshot(snapshot: VehiclesSnapshotV2): void;
  setShapes(source: ShapeSource | null): void;
  setPresentation(state: VehiclePresentationState): void;
  setFollowVehicle(vehicleId: string | null): void;
  setLiveMode(live: boolean): void;
  setReducedMotion(reduced: boolean): void;
  ensureStyle(): void;
  destroy(): void;
}

interface LayerState {
  engine: MotionEngine;
  samples: Map<string, TrackSample>;
  presentation: VehiclePresentationState;
  colorMap: Map<string, string>;
  lastSnapshot: VehiclesSnapshotV2 | null;
  lastFeatures: VehicleFeatureCollection | null;
  drewOnce: boolean;
}

function makeState(theme: MapTheme, shapes: ShapeSource | null | undefined): LayerState {
  return {
    engine: createMotionEngine({ shapes: shapes ?? null }),
    samples: new Map(),
    presentation: {
      theme,
      routeColorMap: new Map(),
      selectedRouteIds: [],
      selectedVehicleId: null,
    },
    colorMap: new Map(),
    lastSnapshot: null,
    lastFeatures: null,
    drewOnce: false,
  };
}

function writeSource(
  map: MapLibreMap,
  state: LayerState,
  current: TrackSample[]
): void {
  const collection = buildVehicleFeatures(current, {
    routeColorMap: state.colorMap,
    surfaceHex: MAP_SURFACE_HEX[state.presentation.theme],
    selectedRouteIds: state.presentation.selectedRouteIds,
    selectedVehicleId: state.presentation.selectedVehicleId,
  });
  if (state.drewOnce && sameCollection(collection, state.lastFeatures)) return;
  const source = map.getSource(VEHICLE_SOURCE_ID) as GeoJSONSource | undefined;
  if (!source) return;
  state.drewOnce = true;
  state.lastFeatures = collection;
  source.setData(collection as never);
}

/**
 * GPU vehicle layer: samples the FE-5 motion engine once per rAF frame outside
 * React and writes a single GeoJSON source. No per-vehicle DOM nodes exist.
 */
export function createVehicleLayer(
  map: MapLibreMap,
  options: VehicleLayerOptions
): VehicleLayer {
  const state = makeState(options.theme, options.shapes);
  let followId: string | null = null;
  let followStarted = false;
  let frame = 0;

  const reducedMotionRef = { current: false };
  const follow = createFollowController(
    map,
    () => {
      followId = null;
      followStarted = false;
      options.onFollowExit?.();
    },
    () => reducedMotionRef.current
  );

  ensureVehicleLayerStyles(map);
  const unbind = bindVehicleLayerInteractions(map, (id) => options.onVehicleClick?.(id));

  const syncFollow = () => {
    if (!followId) return;
    const sample = state.samples.get(followId);
    if (!sample) return;
    if (!followStarted) {
      follow.start(sample);
      followStarted = true;
      return;
    }
    follow.update(sample);
  };

  const tick = () => {
    frame = requestAnimationFrame(tick);
    const current = state.engine.sampleTracks(Date.now());
    state.samples = new Map(current.map((sample) => [sample.id, sample]));
    syncFollow();
    writeSource(map, state, current);
  };

  frame = requestAnimationFrame(tick);

  return {
    updateSnapshot(snapshot) {
      if (snapshot === state.lastSnapshot) return;
      state.lastSnapshot = snapshot;
      state.engine.updateTracks(snapshot);
      if (followId && !snapshot.vehicles.some((fix) => fix.id === followId)) {
        followId = null;
        followStarted = false;
        follow.exit();
        options.onFollowExit?.();
      }
    },
    setShapes(source) {
      state.engine.setShapes(source ?? null);
    },
    setPresentation(next) {
      const changed =
        next.theme !== state.presentation.theme ||
        next.routeColorMap !== state.presentation.routeColorMap;
      state.presentation = next;
      if (changed) state.colorMap = contrastColors(next.routeColorMap, next.theme);
    },
    setFollowVehicle(vehicleId) {
      if (followId === vehicleId) return;
      const exiting = followId !== null && vehicleId === null;
      followId = vehicleId;
      followStarted = false;
      if (exiting) follow.exit();
      else follow.stop();
      if (!vehicleId) return;
      const sample = state.samples.get(vehicleId);
      if (sample) {
        follow.start(sample);
        followStarted = true;
      }
    },
    setLiveMode(live) {
      state.engine.setLiveMode(live);
    },
    setReducedMotion(reduced) {
      reducedMotionRef.current = reduced;
      state.engine.setReducedMotion(reduced);
    },
    ensureStyle() {
      ensureVehicleLayerStyles(map);
      state.lastFeatures = null;
    },
    destroy() {
      cancelAnimationFrame(frame);
      follow.destroy();
      unbind();
      state.engine.reset();
      state.samples.clear();
    },
  };
}
