import { test, expect } from "../support/test";
import { openBusesTab, openFixtureApp } from "../support/navigation";
import { readCamera, waitForVehicles } from "../support/map";

test("keyboard-accessible bus list opens detail card and toggles follow mode", async ({
  page,
}, testInfo) => {
  const isMobile = Boolean(testInfo.project.use.isMobile);
  await openFixtureApp(page);
  await waitForVehicles(page, 20);
  await openBusesTab(page, isMobile);

  const busRow = page.getByTestId("vehicle-list-item-11316");
  await expect(busRow).toBeVisible();
  await busRow.click();

  const card = page.getByTestId("vehicle-detail-card");
  await expect(card).toBeVisible();
  await expect(page.getByTestId("vehicle-headsign")).toHaveText("1 KENNY TO DOWNTOWN");
  await expect(page.getByTestId("selection-announcer")).toHaveText(
    "Selected bus 11316 on route 1 toward 1 KENNY TO DOWNTOWN."
  );

  const follow = page.getByTestId("vehicle-follow");
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await expect(follow).toContainText("Following");
  await expect
    .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
    .toBeGreaterThanOrEqual(55);
  const camera = await readCamera(page);
  expect(camera.zoom).toBeGreaterThanOrEqual(15.5);

  await page.getByTestId("vehicle-detail-close").click();
  await expect(card).toHaveCount(0);
  await expect(follow).toHaveCount(0);
});

test("dragging the map exits follow mode", async ({ page }, testInfo) => {
  test.skip(Boolean(testInfo.project.use.isMobile), "mouse drag runs on desktop pointer");
  await openFixtureApp(page);
  await waitForVehicles(page, 20);
  await openBusesTab(page, false);
  await page.getByTestId("vehicle-list-item-11316").click();
  const follow = page.getByTestId("vehicle-follow");
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");

  const canvas = page.getByTestId("bus-map").locator("canvas.maplibregl-canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2 + 120, box!.y + box!.height / 2 + 40, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(follow).toHaveAttribute("aria-pressed", "false", { timeout: 8_000 });
  await expect(follow).toContainText("Follow");
  await expect
    .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
    .toBeLessThan(10);
});

test("selecting another vehicle exits follow mode and flattens pitch", async ({
  page,
}, testInfo) => {
  const isMobile = Boolean(testInfo.project.use.isMobile);
  await openFixtureApp(page);
  await waitForVehicles(page, 20);
  await openBusesTab(page, isMobile);
  await page.getByTestId("vehicle-list-item-11316").click();
  const follow = page.getByTestId("vehicle-follow");
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
    .toBeGreaterThanOrEqual(55);

  await openBusesTab(page, isMobile);
  await page.getByTestId("vehicle-list-item-11408").click();
  await expect(page.getByTestId("vehicle-detail-card")).toContainText("Vehicle 11408");
  await expect(page.getByTestId("vehicle-follow")).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
    .toBeLessThan(10);
});
