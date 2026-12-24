import { test, expect } from "../support/test";
import { openFixtureApp, openRoutesTab } from "../support/navigation";
import { readRouteFeatures, waitForVehicles } from "../support/map";

test("Routes page lists 30 Hilliard-OSU and selecting it draws its shapes", async ({
  page,
}, testInfo) => {
  const isMobile = Boolean(testInfo.project.use.isMobile);
  await openFixtureApp(page);
  await waitForVehicles(page, 20);
  await openRoutesTab(page, isMobile);

  const panel = page.getByTestId(isMobile ? "mobile-sheet" : "desktop-panel");
  const routeButton = panel.getByTestId("route-btn-030");
  await expect(routeButton).toBeVisible();
  await expect(routeButton).toHaveAttribute("aria-label", /Route 30 Hilliard-OSU, \d+ buses/);
  await expect(routeButton).toContainText("30");
  await expect(routeButton).toContainText("Hilliard-OSU");
  await expect(routeButton).toHaveAttribute("aria-pressed", "false");

  await routeButton.click();
  await expect(routeButton).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("selection-announcer")).toHaveText("Route 30 selected.");

  await expect
    .poll(async () => (await readRouteFeatures(page, "cota-route-core")).length, {
      timeout: 10_000,
    })
    .toBeGreaterThanOrEqual(3);
  const core = await readRouteFeatures(page, "cota-route-core");
  expect(core.every((feature) => feature.routeId === "030")).toBe(true);
  expect(core.every((feature) => feature.geometryType === "LineString")).toBe(true);
  expect(core.every((feature) => Array.isArray(feature.coordinates))).toBe(true);

  const casing = await readRouteFeatures(page, "cota-route-casing");
  expect(casing.every((feature) => feature.routeId === "030")).toBe(true);
  expect(casing.length).toBe(core.length);

  await expect
    .poll(async () => (await readRouteFeatures(page, "cota-route-stops")).length, {
      timeout: 10_000,
    })
    .toBeGreaterThan(0);
});
