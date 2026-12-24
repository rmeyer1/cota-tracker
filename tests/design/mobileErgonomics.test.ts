import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { detentHeightPx, PEEK_HEIGHT_PX } from "../../client/src/domain/detents";

const root = path.resolve(import.meta.dirname, "..", "..");
const clientSrc = path.join(root, "client", "src");

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

describe("mobile ergonomics", () => {
  it("allows pinch-zoom and covers the full viewport with safe areas", () => {
    const html = read("client/index.html");
    expect(html).toContain("width=device-width");
    expect(html).toContain("initial-scale=1.0");
    expect(html).toContain("viewport-fit=cover");
    expect(html).not.toContain("maximum-scale");
    expect(html).not.toContain("user-scalable=no");
  });

  it("prevents phantom root scroll in both viewport dimensions", () => {
    const indexCss = read("client/src/index.css");
    expect(indexCss).toMatch(/html\s*\{[\s\S]*?overflow:\s*hidden/);
    expect(indexCss).toMatch(/body\s*\{[\s\S]*?overflow:\s*hidden/);
    expect(indexCss).toMatch(/body\s*\{[\s\S]*?overscroll-behavior-y:\s*none/);
    expect(indexCss).toMatch(/#root\s*\{[\s\S]*?height:\s*100dvh/);
    const tracker = read("client/src/pages/tracker.tsx");
    expect(tracker).toContain("h-dvh w-full overflow-hidden");
  });

  it("provides 44x44 touch targets on coarse pointers", () => {
    const spaceCss = read("client/src/ui/tokens/space.css");
    const touchCss = read("client/src/ui/tokens/components.css");
    expect(spaceCss).toContain("--touch-min: 44px");
    expect(touchCss).toContain("@media (pointer: coarse)");
    expect(touchCss).toContain("min-height: var(--touch-min)");
    expect(touchCss).toContain("min-width: var(--touch-min)");
  });

  it("keeps a visible 2 px focus ring for keyboard and assistive users", () => {
    const glassCss = read("client/src/ui/tokens/glass.css");
    expect(glassCss).toContain(":focus-visible");
    expect(glassCss).toContain("outline: 2px solid var(--hud-focus)");
  });

  it("disables CSS animation and transitions under reduced motion", () => {
    const motionCss = read("client/src/ui/tokens/motion.css");
    expect(motionCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(motionCss).toContain(".animate-pulse-dot");
    expect(motionCss).toContain("animation: none");
    const indexCss = read("client/src/index.css");
    expect(indexCss).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(motionCss).toContain("transition-duration: 0.01ms !important");
    const mapCss = read("client/src/map/map.css");
    expect(mapCss).toContain("prefers-reduced-motion: reduce");
    expect(mapCss).toContain("transition: none");
  });

  it("keeps small phone layouts above the sheet peek and within the viewport", () => {
    const phones = [
      { viewportHeight: 667, safeTop: 20, safeBottom: 0 },
      { viewportHeight: 844, safeTop: 47, safeBottom: 34 },
    ];
    const topBarAndSearch = 44 + 12 + 44 + 8;
    for (const metrics of phones) {
      const full = detentHeightPx("full", metrics);
      expect(full).toBeLessThanOrEqual(metrics.viewportHeight - metrics.safeTop - metrics.safeBottom);
      expect(PEEK_HEIGHT_PX + topBarAndSearch).toBeLessThan(full);
    }
  });

  it("bounds the mobile detail dock above the peek sheet with internal scroll", () => {
    const spaceCss = read("client/src/ui/tokens/space.css");
    expect(spaceCss).toContain(".hud-detail-max");
    expect(spaceCss).toContain("--hud-sheet-peek-h");
    expect(spaceCss).toContain("--hud-top-h");
    const dock = read("client/src/components/tracker/TrackerDetailDock.tsx");
    expect(dock).toContain("hud-detail-max");
    const card = read("client/src/ui/hud/VehicleDetailCard.tsx");
    expect(card).toContain("min-h-0");
    expect(card).toContain("overflow-y-auto");
    expect(card).toContain("hud-scroll");
  });

  it("builds map marker DOM with DOM APIs instead of inline HTML templates", () => {
    const mapFiles = walk(path.join(clientSrc, "map"), [".ts", ".tsx"]);
    for (const file of mapFiles) {
      const source = fs.readFileSync(file, "utf8");
      expect(source).not.toMatch(/innerHTML|insertAdjacentHTML|dangerouslySetInnerHTML/);
    }
  });

  it("gives icon-only header controls programmatic accessible names", () => {
    const topBar = read("client/src/ui/hud/MobileTopBar.tsx");
    expect(topBar).toContain('aria-label="Layers"');
    expect(topBar).toContain("aria-pressed={layersOpen}");
    const pillBar = read("client/src/ui/hud/DesktopPillBar.tsx");
    expect(pillBar).toContain('aria-label="Recenter map"');
    expect(pillBar).toContain("aria-pressed={active}");
    const theme = read("client/src/ui/hud/ThemeToggle.tsx");
    expect(theme).toContain("aria-label={theme === \"dark\"");
  });
});
