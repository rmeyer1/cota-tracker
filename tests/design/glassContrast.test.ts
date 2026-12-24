import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { contrastRatio, routeTextContrast } from "../../client/src/domain/contrast";

const root = path.resolve(import.meta.dirname, "..", "..");
const colorCss = fs.readFileSync(
  path.join(root, "client", "src", "ui", "tokens", "color.css"),
  "utf8"
);

function block(selector: string): Record<string, string> {
  const start = colorCss.indexOf(`${selector} {`);
  const end = colorCss.indexOf("}", start);
  const tokens: Record<string, string> = {};
  for (const line of colorCss.slice(start, end).split("\n")) {
    const match = line.match(/--([\w-]+):\s*([^;]+);/);
    if (match) tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

const light = block(":root");
const dark = block(".dark");

function hexFromRgba(value: string): { alpha: number; rgb: string } {
  const alphaMatch = value.match(/^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})$/);
  if (alphaMatch) {
    return {
      rgb: alphaMatch[1],
      alpha: parseInt(alphaMatch[2], 16) / 255,
    };
  }
  const rgb = value.replace(/^#/, "").slice(0, 6);
  return { rgb, alpha: 1 };
}

function composite(fg: { rgb: string; alpha: number }, backdrop: string): string {
  const blend = (channel: number) => {
    const front = parseInt(fg.rgb.slice(channel * 2, channel * 2 + 2), 16);
    const back = parseInt(backdrop.slice(channel * 2, channel * 2 + 2), 16);
    const value = Math.round(front * fg.alpha + back * (1 - fg.alpha));
    return value.toString(16).padStart(2, "0");
  };
  return blend(0) + blend(1) + blend(2);
}

function surface(tokens: Record<string, string>, glassToken: string): string {
  return composite(hexFromRgba(tokens[glassToken]), tokens["hud-map-bg"].slice(1));
}

describe("WCAG AA contrast on glass surfaces", () => {
  const pairs = [
    ["hud-ink", 7],
    ["hud-ink-muted", 4.5],
    ["hud-ink-faint", 4.5],
    ["hud-accent", 4.5],
    ["hud-danger", 4.5],
    ["hud-warn", 4.5],
    ["hud-ok", 4.5],
  ] as const;

  for (const [scheme, tokens] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    it(`passes AA for every ink token on ${scheme} glass`, () => {
      for (const glassToken of ["hud-glass", "hud-glass-strong"]) {
        const bg = surface(tokens, glassToken);
        for (const [token, minimum] of pairs) {
          const ink = tokens[token].replace(/^#/, "");
          const ratio = contrastRatio(ink, bg);
          expect(ratio, `${scheme} ${token} on ${glassToken}`).toBeGreaterThanOrEqual(minimum);
        }
      }
    });

    it(`keeps accent ink legible when accent fills a button (${scheme})`, () => {
      const ratio = contrastRatio(
        tokens["hud-accent-ink"].replace(/^#/, ""),
        tokens["hud-accent"].replace(/^#/, "")
      );
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("keeps white text on the fallback route badge above AA", () => {
    const fallback = light["hud-route-fallback"].replace(/^#/, "");
    expect(contrastRatio("ffffff", fallback)).toBeGreaterThanOrEqual(4.5);
    expect(routeTextContrast(fallback)).toBeGreaterThanOrEqual(4.5);
  });
});
