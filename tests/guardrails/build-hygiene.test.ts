import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";

const root = path.resolve(import.meta.dirname, "..", "..");

describe("build hygiene", () => {
  it("bundles React locally: no external React script tags in client/index.html", () => {
    const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
    expect(html).not.toMatch(/<script[^>]+src=["']https?:\/\//i);
    expect(html).not.toContain("unpkg.com");
    expect(html).toContain('src="/src/main.tsx"');
  });

  it("has no stray text after the closing html tag", () => {
    const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
    expect(html.trimEnd().endsWith("</html>")).toBe(true);
    expect(html).not.toContain("artificially bumped");
  });

  it("keeps exactly one Vite config and one Tailwind config", () => {
    const rootFiles = fs.readdirSync(root);
    const viteConfigs = rootFiles.filter((f) => /^vite\.config\./.test(f));
    const tailwindConfigs = rootFiles.filter((f) => /^tailwind\.config\./.test(f));
    expect(viteConfigs).toEqual(["vite.config.ts"]);
    expect(tailwindConfigs).toEqual(["tailwind.config.ts"]);
    expect(fs.existsSync(path.join(root, "client", "tailwind.config.ts"))).toBe(false);
  });

  it("does not depend on better-sqlite3 or removed scaffold packages", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const gone of ["better-sqlite3", "@types/better-sqlite3", "framer-motion", "next-themes", "react-icons", "react-leaflet", "passport", "memorystore", "postgres-js", "express-session"]) {
      expect(all[gone]).toBeUndefined();
    }
  });

  it("replaces Leaflet with MapLibre GL JS", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const gone of ["leaflet", "@types/leaflet", "react-leaflet"]) {
      expect(all[gone]).toBeUndefined();
    }
    expect(all["maplibre-gl"]).toBeDefined();
    expect(fs.readFileSync(path.join(root, "client", "src", "index.css"), "utf8")).not.toMatch(
      /leaflet/i
    );
  });
});
