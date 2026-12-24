import { createLiveTransport, type LiveTransportOptions } from "./liveTransport";
import type { VehicleSource } from "./types";

export type LiveSourceOptions = LiveTransportOptions;

export function createLiveSource(options: LiveSourceOptions = {}): VehicleSource {
  return createLiveTransport(options);
}
