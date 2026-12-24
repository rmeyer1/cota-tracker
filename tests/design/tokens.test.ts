import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";

const root = path.resolve(import.meta.dirname, "..", "..");
const clientSrc = path.join(root, "client", "src");
const HEX_RE = /#[0-9a-fA-F]{3,8}\b/;

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("design tokens", () => {
  it("keeps every color token and glass recipe in ui/tokens", () => {
    const tokenDir = path.join(clientSrc, "ui", "tokens");
    const files = fs.readdirSync(tokenDir);
    expect(files).toEqual(
      expect.arrayContaining([
        "color.css",
        "type.css",
        "space.css",
        "elevation.css",
        "glass.css",
        "motion.css",
        "index.css",
      ])
    );
    const colorCss = fs.readFileSync(path.join(tokenDir, "color.css"), "utf8");
    expect(colorCss).toContain("--hud-glass: #101216b8");
    expect(colorCss).toContain("--hud-glass: #ffffffc7");
    expect(colorCss).toContain("--hud-ink: #eceef1");
    expect(colorCss).toContain("--hud-ink: #16181c");
    expect(glassCss()).toContain("blur(20px) saturate(1.5)");
  });

  it("has zero hardcoded hex values in HUD components and domain code", () => {
    const targets = [
      ...walk(path.join(clientSrc, "ui", "hud"), [".ts", ".tsx"]),
      ...walk(path.join(clientSrc, "domain"), [".ts", ".tsx"]),
      ...walk(path.join(clientSrc, "components", "tracker"), [".ts", ".tsx"]),
      path.join(clientSrc, "pages", "tracker.tsx"),
    ];
    const offenders: string[] = [];
    for (const file of targets) {
      const source = stripComments(fs.readFileSync(file, "utf8"));
      if (HEX_RE.test(source.replace(/\$\{.*?\}/g, ""))) {
        offenders.push(path.relative(root, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("defines the seven-step type scale and tabular numerals", () => {
    const typeCss = fs.readFileSync(path.join(clientSrc, "ui", "tokens", "type.css"), "utf8");
    for (const size of ["10.5px", "11px", "12px", "12.5px", "13px", "15px", "17px"]) {
      expect(typeCss).toContain(size);
    }
    expect(glassCss()).toContain("font-variant-numeric: tabular-nums");
  });

  it("falls back to solid panels under prefers-reduced-transparency", () => {
    const css = glassCss();
    expect(css).toContain("prefers-reduced-transparency: reduce");
    expect(css).toContain("backdrop-filter: none");
  });

  it("provides a visible focus ring utility", () => {
    expect(glassCss()).toContain(":focus-visible");
    expect(glassCss()).toContain("outline: 2px solid var(--hud-focus)");
  });

  it("self-hosts Inter and loads no CDN font links", () => {
    const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("fonts.gstatic.com");
    expect(html).not.toContain("fontshare.com");
    expect(html).not.toContain("<link href=\"https://");
    const main = fs.readFileSync(path.join(clientSrc, "main.tsx"), "utf8");
    expect(main).toContain("@fontsource-variable/inter");
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    expect(pkg.dependencies["@fontsource-variable/inter"]).toBeTruthy();
  });

  it("keeps reduced-transparency and safe-area CSS intact", () => {
    const indexCss = fs.readFileSync(path.join(clientSrc, "index.css"), "utf8");
    expect(indexCss).toContain("-webkit-fill-available");
    expect(indexCss).toContain("100dvh");
    const spaceCss = fs.readFileSync(path.join(clientSrc, "ui", "tokens", "space.css"), "utf8");
    expect(spaceCss).toContain("env(safe-area-inset-top");
    expect(spaceCss).toContain("env(safe-area-inset-bottom");
    expect(spaceCss).toContain("--hud-panel-w: 288px");
    expect(spaceCss).toContain("--hud-pill-h: 40px");
    expect(spaceCss).toContain("--hud-top-h: 44px");
    expect(spaceCss).toContain("--hud-sheet-peek-h: 148px");
    expect(spaceCss).toContain("--hud-sheet-mid-h: 52dvh");
    expect(spaceCss).toContain("--r: 12px");
  });

  it("does not import map internals or transport from ui/", () => {
    const uiFiles = walk(path.join(clientSrc, "ui"), [".ts", ".tsx"]);
    const offenders: string[] = [];
    for (const file of uiFiles) {
      const source = fs.readFileSync(file, "utf8");
      if (/from\s+["']@\/(components|map|transport)/.test(source)) {
        offenders.push(path.relative(root, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});

function glassCss(): string {
  const dir = path.join(clientSrc, "ui", "tokens");
  return ["glass.css", "components.css", "motion.css"]
    .map((name) => fs.readFileSync(path.join(dir, name), "utf8"))
    .join("\n");
}
