import { fixtureSnapshots } from "./fixtureSnapshots";
import { createFixtureSource, type FixtureSourceOptions } from "./fixtureSource";
import { createLiveSource, type LiveSourceOptions } from "./liveSource";
import { parseSourceParams, type SourceParams } from "./sourceParams";
import type { VehicleSource } from "./types";

export * from "./types";
export * from "./playbackClock";
export * from "./sourceParams";
export * from "./fixtureSource";
export * from "./legacyVehicles";
export * from "./liveAdapter";
export * from "./freshness";
export * from "./clockSkew";
export * from "./snapshotDedupe";

export interface CreateSourceOptions {
  live?: LiveSourceOptions;
  fixture?: FixtureSourceOptions;
}

export function createVehicleSource(
  params: SourceParams,
  options: CreateSourceOptions = {}
): VehicleSource {
  if (params.source === "fixture") {
    return createFixtureSource(fixtureSnapshots, {
      ...options.fixture,
      speed: params.speed,
      loop: params.loop,
    });
  }
  return createLiveSource(options.live);
}

export function createSourceForLocation(
  search: string,
  hash: string,
  options: CreateSourceOptions = {}
): VehicleSource {
  return createVehicleSource(parseSourceParams(search, hash), options);
}
