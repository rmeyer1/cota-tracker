// Vehicle transport endpoints are configurable so the client can run both
// same-origin (local dev, Render) and split-origin (Vercel frontend + Render API).
export const VEHICLES_API_PATH = "/api/v2/vehicles";
export const VEHICLES_WS_PATH = "/ws/v2/vehicles";

type TransportEnv = Record<string, unknown>;

export interface TransportLocation {
  protocol: string;
  host: string;
}

export interface TransportUrlContext {
  env?: TransportEnv;
  location?: TransportLocation | null;
}

function runtimeEnv(): TransportEnv {
  // Direct property access lets Vite statically replace the value at build time.
  return {
    VITE_API_URL: import.meta.env.VITE_API_URL,
    VITE_WS_URL: import.meta.env.VITE_WS_URL,
  };
}

function runtimeLocation(): TransportLocation | null {
  if (typeof window === "undefined") return null;
  return { protocol: window.location.protocol, host: window.location.host };
}

function readEnvString(env: TransportEnv, key: string): string {
  const value = env?.[key];
  return typeof value === "string" ? value.trim() : "";
}

function toWebSocketScheme(url: string): string {
  if (/^https:/i.test(url)) return `wss:${url.slice(6)}`;
  if (/^http:/i.test(url)) return `ws:${url.slice(5)}`;
  return url;
}

function withDefaultWsPath(url: string): string {
  const trimmed = url.replace(/\/+$/, "");
  const schemeEnd = trimmed.indexOf("://");
  if (schemeEnd < 0) return trimmed;
  return trimmed.indexOf("/", schemeEnd + 3) < 0 ? `${trimmed}${VEHICLES_WS_PATH}` : trimmed;
}

function sameOriginWsUrl(location: TransportLocation | null | undefined): string {
  if (!location || !location.host) return "";
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${location.host}${VEHICLES_WS_PATH}`;
}

/** API origin/path prefix without a trailing slash; empty means same-origin relative. */
export function deriveApiBase(env: TransportEnv = runtimeEnv()): string {
  const base = readEnvString(env, "VITE_API_URL").replace(/\/+$/, "");
  return base === "/" ? "" : base;
}

/** REST URL for the live vehicle snapshot; relative when VITE_API_URL is unset. */
export function deriveVehiclesUrl(context: TransportUrlContext = {}): string {
  const base = deriveApiBase(context.env ?? runtimeEnv());
  return base ? `${base}${VEHICLES_API_PATH}` : VEHICLES_API_PATH;
}

/**
 * WebSocket URL for live vehicle pushes. Precedence: explicit VITE_WS_URL,
 * then the VITE_API_URL origin with http->ws / https->wss, then same origin.
 */
export function deriveVehiclesWsUrl(context: TransportUrlContext = {}): string {
  const env = context.env ?? runtimeEnv();
  const explicit = readEnvString(env, "VITE_WS_URL");
  if (explicit) return withDefaultWsPath(toWebSocketScheme(explicit));
  const apiBase = deriveApiBase(env);
  if (/^https?:\/\//i.test(apiBase)) {
    const origin = /^https?:\/\/[^/?#]+/i.exec(apiBase)?.[0];
    if (origin) return withDefaultWsPath(toWebSocketScheme(origin));
  }
  const location = context.location === undefined ? runtimeLocation() : context.location;
  return sameOriginWsUrl(location);
}
