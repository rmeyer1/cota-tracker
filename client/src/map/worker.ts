import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

let configured = false;

/** Point MapLibre at the bundled worker asset so the map loads tiles offline of a CDN. */
export function configureMapWorker(): void {
  if (configured) return;
  configured = true;
  setWorkerUrl(workerUrl);
}
