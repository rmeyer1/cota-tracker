import fs from "node:fs/promises";
import path from "node:path";
import { resolveGtfsDir } from "./paths";
import type { UpstreamProbe } from "./upstream";

/** Persisted probe of the upstream zip the local GTFS files were extracted from. */
export const PROBE_MARKER_FILE = ".gtfs-upstream.json";

export interface ProbeMarkerStore {
  read: () => Promise<UpstreamProbe | null>;
  write: (probe: UpstreamProbe) => Promise<void>;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export async function readProbeMarker(
  dir: string = resolveGtfsDir(),
): Promise<UpstreamProbe | null> {
  try {
    const raw = await fs.readFile(path.join(dir, PROBE_MARKER_FILE), "utf-8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const etag = textOrNull(parsed.etag);
    const lastModified = textOrNull(parsed.lastModified);
    if (!etag && !lastModified) return null;
    return { etag, lastModified };
  } catch {
    return null;
  }
}

export async function writeProbeMarker(
  probe: Pick<UpstreamProbe, "etag" | "lastModified">,
  dir: string = resolveGtfsDir(),
): Promise<void> {
  try {
    await fs.mkdir(dir, { recursive: true });
    const body = JSON.stringify({
      etag: textOrNull(probe.etag),
      lastModified: textOrNull(probe.lastModified),
    });
    await fs.writeFile(path.join(dir, PROBE_MARKER_FILE), body);
  } catch (err) {
    console.warn(`[Static] Failed to persist upstream marker: ${(err as Error).message}`);
  }
}

export function createProbeMarkerStore(dir: string = resolveGtfsDir()): ProbeMarkerStore {
  return {
    read: () => readProbeMarker(dir),
    write: (probe) => writeProbeMarker(probe, dir),
  };
}
