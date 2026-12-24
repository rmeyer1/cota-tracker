// Muted CARTO vector basemaps. Keep basemap URLs and key handling in this module
// so the provider or presets can be swapped without touching map components.
export type MapTheme = "light" | "dark";

export const CARTO_STYLE_URLS: Record<MapTheme, string> = {
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

type MapEnv = Record<string, unknown>;

function runtimeEnv(): MapEnv {
  // Direct property access lets Vite statically replace the value at build time.
  return { VITE_CARTO_API_KEY: import.meta.env.VITE_CARTO_API_KEY };
}

export function readCartoApiKey(env: MapEnv = runtimeEnv()): string {
  const value = env?.VITE_CARTO_API_KEY;
  return typeof value === "string" ? value.trim() : "";
}

export function buildMapStyleUrl(theme: MapTheme, apiKey: string): string {
  const base = CARTO_STYLE_URLS[theme];
  const key = apiKey.trim();
  return key ? `${base}?api_key=${encodeURIComponent(key)}` : base;
}

export function getMapStyleUrl(theme: MapTheme, env: MapEnv = runtimeEnv()): string {
  return buildMapStyleUrl(theme, readCartoApiKey(env));
}
