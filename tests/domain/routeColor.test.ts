import { describe, expect, it } from "vitest";
import { ensureRouteContrast, routeContrastRatio } from "../../client/src/domain/routeColor";

const LIGHT_SURFACE = "eef0f3";
const DARK_SURFACE = "0d1015";
const COTA_COLORS = ["00205B", "007B4B", "AF272F", "402A16"];

describe("route map color contrast", () => {
  it("keeps already-safe COTA colors unchanged on light surface", () => {
    expect(ensureRouteContrast("00205B", LIGHT_SURFACE)).toBe("#00205b");
    expect(routeContrastRatio("#00205b", LIGHT_SURFACE)).toBeGreaterThanOrEqual(3);
  });

  it("lightens navy route color on the dark basemap", () => {
    const adjusted = ensureRouteContrast("00205B", DARK_SURFACE);
    expect(adjusted).not.toBe("#00205b");
    expect(adjusted).toMatch(/^#[0-9a-f]{6}$/);
    expect(routeContrastRatio(adjusted, DARK_SURFACE)).toBeGreaterThanOrEqual(3);
  });

  it("guarantees at least 3:1 for every COTA route color on both themes", () => {
    for (const color of COTA_COLORS) {
      for (const surface of [LIGHT_SURFACE, DARK_SURFACE]) {
        const adjusted = ensureRouteContrast(color, surface);
        expect(routeContrastRatio(adjusted, surface), `${color} on ${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("falls back to the default route color for missing or malformed input", () => {
    for (const surface of [LIGHT_SURFACE, DARK_SURFACE]) {
      for (const raw of [null, undefined, "", "not-a-color"]) {
        const adjusted = ensureRouteContrast(raw, surface);
        expect(routeContrastRatio(adjusted, surface), `fallback on ${surface}`).toBeGreaterThanOrEqual(3);
      }
      expect(routeContrastRatio(labelForFallback(surface), surface)).toBeGreaterThanOrEqual(3);
    }
  });
});

function labelForFallback(surface: string): string {
  return ensureRouteContrast("2563eb", surface);
}
