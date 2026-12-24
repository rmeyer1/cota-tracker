import { clamp, lerpLatLon } from "./geo";
import { smoothHeading } from "./heading";
import { interpolateInterval } from "./interpolate";
import {
  fadeInAlpha,
  fadeOutAlpha,
  fadeOverAlpha,
  fadeOverProgress,
  smoothstep,
} from "./lifecycle";
import type { MotionConfig } from "./motionConfig";
import type { FixEntry, PathPoint, TrackSample, VehicleTrack } from "./motionTypes";

export interface SampleContext {
  config: MotionConfig;
  reducedMotion: boolean;
}

interface RawSample {
  lat: number;
  lon: number;
  s: number | null;
  mode: TrackSample["mode"];
  bearing: number | null;
  alpha: number;
}

function holdPoint(point: PathPoint, alpha = 1): RawSample {
  return {
    lat: point.lat,
    lon: point.lon,
    s: point.s,
    mode: point.mode,
    bearing: point.bearing,
    alpha,
  };
}

function sampleTransition(entry: FixEntry, playbackMs: number): RawSample {
  const progress = fadeOverProgress(playbackMs, entry.timeMs, entry.fadeMs) ?? 1;
  const alpha = fadeOverAlpha(progress);
  const anchor = progress < 0.5 ? (entry.fadeFrom ?? entry.point) : entry.point;
  return holdPoint(anchor, alpha);
}

function sampleNormalInterval(entry: FixEntry, playbackMs: number, config: MotionConfig): RawSample {
  if (!entry.interval) return holdPoint(entry.point);
  const sampled = interpolateInterval(
    entry.interval,
    playbackMs,
    config.coastMs,
    config.standingDriftLimitM
  );
  return {
    lat: sampled.lat,
    lon: sampled.lon,
    s: sampled.s,
    mode: entry.interval.mode,
    bearing: sampled.bearing ?? entry.point.bearing,
    alpha: 1,
  };
}

function transitionActiveAt(entry: FixEntry, playbackMs: number): boolean {
  return entry.fadeMs > 0 && playbackMs < entry.timeMs && playbackMs >= entry.timeMs - entry.fadeMs;
}

function sampleBeforeNext(
  entries: FixEntry[],
  nextIndex: number,
  playbackMs: number,
  config: MotionConfig
): RawSample {
  const next = entries[nextIndex];
  if (next.kind !== "normal" && transitionActiveAt(next, playbackMs)) {
    return sampleTransition(next, playbackMs);
  }
  if (next.kind === "normal" && next.interval) {
    return sampleNormalInterval(next, playbackMs, config);
  }
  if (nextIndex > 0) {
    const previous = entries[nextIndex - 1];
    if (previous.kind === "normal" && previous.interval) {
      return sampleNormalInterval(previous, playbackMs, config);
    }
    return holdPoint(previous.point);
  }
  return holdPoint(next.fadeFrom ?? next.point);
}

function sampleAfterLatest(entries: FixEntry[], playbackMs: number, config: MotionConfig): RawSample {
  const latest = entries[entries.length - 1];
  if (latest.kind === "normal" && latest.interval) {
    return sampleNormalInterval(latest, playbackMs, config);
  }
  return holdPoint(latest.point);
}

function nextEntryIndex(entries: FixEntry[], playbackMs: number): number {
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].timeMs > playbackMs) return i;
  }
  return -1;
}

function sampleGlide(
  entries: FixEntry[],
  playbackMs: number,
  config: MotionConfig
): RawSample | null {
  if (entries.length === 0) return null;
  const index = nextEntryIndex(entries, playbackMs);
  if (index >= 0) return sampleBeforeNext(entries, index, playbackMs, config);
  return sampleAfterLatest(entries, playbackMs, config);
}

function sampleStepped(
  entries: FixEntry[],
  playbackMs: number
): RawSample | null {
  if (entries.length === 0) return null;
  let chosen: FixEntry | null = null;
  for (const entry of entries) {
    if (entry.timeMs <= playbackMs) chosen = entry;
    else break;
  }
  return chosen ? holdPoint(chosen.point) : null;
}

function applyPendingBlend(
  track: VehicleTrack,
  raw: RawSample,
  playbackMs: number
): RawSample {
  const blend = track.pendingBlend;
  if (!blend) return raw;
  const progress =
    blend.durationMs > 0
      ? clamp((playbackMs - blend.startPlaybackMs) / blend.durationMs, 0, 1)
      : 1;
  const pos = lerpLatLon(blend.from, { lat: raw.lat, lon: raw.lon }, smoothstep(progress));
  if (progress >= 1) track.pendingBlend = null;
  return { ...raw, lat: pos.lat, lon: pos.lon };
}

function presenceAlpha(
  track: VehicleTrack,
  playbackMs: number,
  baseAlpha: number,
  config: MotionConfig
): number {
  let alpha = baseAlpha;
  alpha = Math.min(alpha, fadeInAlpha(playbackMs - track.appearMs, config.timings.fadeInMs));
  if (!track.present && track.goneMs !== null) {
    alpha = Math.min(alpha, fadeOutAlpha(playbackMs - track.goneMs, config.timings.fadeOutMs));
  }
  return clamp(alpha, 0, 1);
}

function buildSample(
  track: VehicleTrack,
  playbackMs: number,
  raw: RawSample,
  alpha: number,
  context: SampleContext
): TrackSample {
  const dtMs =
    track.lastPlaybackMs === null ? 0 : Math.max(0, playbackMs - track.lastPlaybackMs);
  const heading = smoothHeading(track.heading, raw.bearing, dtMs, {
    reducedMotion: context.reducedMotion,
  });
  track.heading = heading;
  track.lastPlaybackMs = playbackMs;
  track.lastSamplePoint = { lat: raw.lat, lon: raw.lon };
  return {
    id: track.id,
    lon: raw.lon,
    lat: raw.lat,
    heading: heading ?? 0,
    alpha,
    routeId: track.routeId,
    mode: raw.mode,
  };
}

/**
 * Samples a vehicle track at playback time: continuous shape/GPS glide over the
 * fix interval, outlier crossfade, stepped reduced-motion fallback and smoothed heading.
 */
export function sampleTrack(
  track: VehicleTrack,
  playbackMs: number,
  context: SampleContext
): TrackSample | null {
  const entries = track.buffer.entries();
  if (entries.length === 0) return null;
  if (context.reducedMotion) {
    if (playbackMs < track.appearMs) return null;
    const stepped = sampleStepped(entries, playbackMs);
    if (!stepped) return null;
    const alpha = track.present && track.goneMs === null ? 1 : 0;
    return buildSample(track, playbackMs, stepped, alpha, context);
  }
  const sampled = sampleGlide(entries, playbackMs, context.config);
  if (!sampled) return null;
  const blended = applyPendingBlend(track, sampled, playbackMs);
  const alpha = presenceAlpha(track, playbackMs, blended.alpha, context.config);
  return buildSample(track, playbackMs, blended, alpha, context);
}

/** Whether a missing track has finished fading out and can be dropped. */
export function isTrackRetired(
  track: VehicleTrack,
  playbackMs: number,
  config: MotionConfig
): boolean {
  if (track.present || track.goneMs === null) return false;
  return playbackMs >= track.goneMs + config.timings.fadeOutMs;
}
