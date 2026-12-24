import type { VehicleFixV2 } from "@shared/contract";
import type { FixBuffer } from "./fixBuffer";
import type { LatLon } from "./geo";
import type { PreparedShape } from "./shape";

export const MAX_BUS_SPEED_MPS = 45;
export const MAX_SNAP_DISTANCE_M = 40;
export const MIN_GLIDE_MS = 8_000;
export const MAX_GLIDE_MS = 60_000;

export type MotionMode = "shape" | "gps";

export interface PathPoint extends LatLon {
  mode: MotionMode;
  s: number | null;
  shapeId: string | null;
  bearing: number | null;
}

export interface StandingAnchor extends LatLon {
  s: number | null;
  shapeId: string | null;
}

export interface IntervalSpec {
  from: PathPoint;
  to: PathPoint;
  fromTimeMs: number;
  toTimeMs: number;
  mode: MotionMode;
  standing: boolean;
  anchor: StandingAnchor | null;
  coastSpeedMps: number;
  shape: PreparedShape | null;
}

export type FixKind = "normal" | "fadeOver" | "reset";

export interface FixEntry {
  fix: VehicleFixV2;
  timeMs: number;
  point: PathPoint;
  kind: FixKind;
  interval: IntervalSpec | null;
  fadeFrom: PathPoint | null;
  fadeMs: number;
}

export interface PendingBlend {
  from: LatLon;
  startPlaybackMs: number;
  durationMs: number;
}

export interface VehicleTrack {
  id: string;
  routeId: string;
  present: boolean;
  buffer: FixBuffer<FixEntry>;
  appearMs: number;
  goneMs: number | null;
  standAnchor: StandingAnchor | null;
  pendingBlend: PendingBlend | null;
  heading: number | null;
  lastPlaybackMs: number | null;
  lastSamplePoint: LatLon | null;
}

export interface TrackSample {
  id: string;
  lon: number;
  lat: number;
  heading: number;
  alpha: number;
  routeId: string;
  mode: MotionMode;
}
