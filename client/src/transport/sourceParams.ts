import type { VehicleSourceKind } from "./types";

export const MIN_SPEED = 0.05;
export const MAX_SPEED = 1000;

export interface SourceParams {
  source: VehicleSourceKind;
  speed: number;
  loop: boolean;
}

function hashQuery(hash: string): string {
  const queryIndex = hash.indexOf("?");
  return queryIndex >= 0 ? hash.slice(queryIndex + 1) : "";
}

function readParam(search: URLSearchParams, hash: URLSearchParams, key: string): string | null {
  return hash.get(key) ?? search.get(key);
}

export function normalizeSpeed(raw: string | number | null | undefined): number {
  const value = typeof raw === "number" ? raw : raw ? Number(raw) : 1;
  if (!Number.isFinite(value) || value <= 0) return 1;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, value));
}

export function parseSourceParams(search = "", hash = ""): SourceParams {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hashQuery(hash));
  const source = readParam(searchParams, hashParams, "source") === "fixture" ? "fixture" : "live";
  const loop = readParam(searchParams, hashParams, "loop");
  return {
    source,
    speed: normalizeSpeed(readParam(searchParams, hashParams, "speed")),
    loop: loop === "1" || loop === "true",
  };
}
