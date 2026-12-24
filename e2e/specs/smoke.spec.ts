import { test, expect } from "../support/test";

test("app loads and renders the map canvas", async ({ page, externalRequests }) => {
  await page.goto("/?source=fixture");
  await expect(page.getByTestId("tracker-page")).toBeVisible();
  await expect(page.getByTestId("bus-map").locator("canvas.maplibregl-canvas")).toBeVisible();
  await expect(page.getByTestId("map-ready")).toBeAttached();
  expect(externalRequests.filter((url) => !url.startsWith("https://basemaps.cartocdn.com/"))).toEqual([]);
});
