import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  normalizeHexColor,
  pickRouteInk,
  relativeLuminance,
  routeTextContrast,
} from "../../client/src/domain/contrast";
import { filterRoutes, sortRoutes, splitByActivity } from "../../client/src/domain/routes";

describe("route badge contrast", () => {
  it("normalizes 3- and 6-digit hex colors", () => {
    expect(normalizeHexColor("#fff")).toBe("ffffff");
    expect(normalizeHexColor("2563EB")).toBe("2563eb");
    expect(normalizeHexColor("not-a-color")).toBeNull();
    expect(normalizeHexColor(null)).toBeNull();
  });

  it("computes WCAG relative luminance and contrast", () => {
    expect(relativeLuminance("ffffff")).toBeCloseTo(1, 5);
    expect(relativeLuminance("000000")).toBeCloseTo(0, 5);
    expect(contrastRatio("ffffff", "000000")).toBeCloseTo(21, 2);
    expect(contrastRatio("2563eb", "ffffff")).toBeGreaterThan(4.5);
  });

  it("chooses the ink with higher contrast for route colors", () => {
    expect(pickRouteInk("2563eb")).toBe("light");
    expect(pickRouteInk("ffe066")).toBe("dark");
    expect(pickRouteInk("0b0d10")).toBe("light");
    expect(pickRouteInk("ffffff")).toBe("dark");
  });

  it("guarantees at least 4.5:1 for any route color using light or dark ink", () => {
    const samples = ["2563eb", "e12d0f", "f59e0b", "16a34a", "7c3aed", "ec4899", "00bcd4", "a3e635"];
    for (const color of samples) {
      expect(routeTextContrast(color)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("route list helpers", () => {
  const routes = [
    { routeId: "002", routeShortName: "2", routeLongName: "Cleveland Ave", routeColor: "2563eb" },
    { routeId: "010", routeShortName: "10", routeLongName: "Broad St", routeColor: "e12d0f" },
    { routeId: "001", routeShortName: "1", routeLongName: "High St", routeColor: null },
  ];

  it("sorts numeric short names numerically", () => {
    expect(sortRoutes(routes).map((r) => r.routeShortName)).toEqual(["1", "2", "10"]);
  });

  it("filters by short name, long name and id", () => {
    expect(filterRoutes(routes, "broad").map((r) => r.routeId)).toEqual(["010"]);
    expect(filterRoutes(routes, "002").map((r) => r.routeId)).toEqual(["002"]);
    expect(filterRoutes(routes, "  ")).toHaveLength(3);
  });

  it("splits active routes using vehicle counts", () => {
    const { active, inactive } = splitByActivity(routes, { "002": 3 });
    expect(active.map((r) => r.routeId)).toEqual(["002"]);
    expect(inactive).toHaveLength(2);
  });
});
