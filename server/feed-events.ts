export type VehicleFeedListener = (feedTimeMs: number) => void;

const vehicleFeedListeners = new Set<VehicleFeedListener>();

/** Subscribes to accepted upstream vehicle feed revisions (new feedTime only). */
export function onVehicleFeedUpdate(listener: VehicleFeedListener): () => void {
  vehicleFeedListeners.add(listener);
  return () => {
    vehicleFeedListeners.delete(listener);
  };
}

export function emitVehicleFeedUpdate(feedTimeMs: number): void {
  for (const listener of [...vehicleFeedListeners]) {
    try {
      listener(feedTimeMs);
    } catch (err) {
      console.error(`[Feed] Listener failed: ${(err as Error).message}`);
    }
  }
}
