import { describe, expect, it } from "vitest";
import {
  buildMapStyleUrl,
  CARTO_STYLE_URLS,
  getMapStyleUrl,
  readCartoApiKey,
} from "../../client/src/config/mapStyles";

describe("map style configuration", () => {
  it("uses muted CARTO Positron and Dark Matter vector styles", () => {
    expect(CARTO_STYLE_URLS.light).toBe(
      "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json"
    );
    expect(CARTO_STYLE_URLS.dark).toBe(
      "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
    );
  });

  it("falls back to the unauthenticated CARTO style URL when no key is set", () => {
    expect(buildMapStyleUrl("light", "")).toBe(CARTO_STYLE_URLS.light);
    expect(buildMapStyleUrl("dark", "   ")).toBe(CARTO_STYLE_URLS.dark);
    expect(getMapStyleUrl("light", {})).toBe(CARTO_STYLE_URLS.light);
  });

  it("appends the CARTO key query parameter when configured", () => {
    const url = buildMapStyleUrl("dark", " test-key ");
    expect(url).toBe(`${CARTO_STYLE_URLS.dark}?key=test-key`);
    expect(url).not.toContain("api_key=");
  });

  it("encodes special characters in the API key", () => {
    expect(buildMapStyleUrl("light", "a+b/c=")).toBe(
      `${CARTO_STYLE_URLS.light}?key=a%2Bb%2Fc%3D`
    );
  });

  it("reads VITE_CARTO_API_KEY from environment config only", () => {
    expect(readCartoApiKey({ VITE_CARTO_API_KEY: "  env-key  " })).toBe("env-key");
    expect(readCartoApiKey({ VITE_CARTO_API_KEY: 123 })).toBe("");
    expect(readCartoApiKey({})).toBe("");
    expect(getMapStyleUrl("dark", { VITE_CARTO_API_KEY: "env-key" })).toBe(
      `${CARTO_STYLE_URLS.dark}?key=env-key`
    );
  });
});
