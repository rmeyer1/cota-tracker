import { test, expect } from "../support/test";
import { openFixtureApp, openLayers } from "../support/navigation";
import { readStyleUrl, waitForVehicles } from "../support/map";

test("layers popover defaults cameras off, delayed playback and toggles basemap theme", async ({
  page,
}, testInfo) => {
  const isMobile = Boolean(testInfo.project.use.isMobile);
  await openFixtureApp(page);
  await waitForVehicles(page, 20);

  const popover = await openLayers(page, isMobile ? "mobile-layers" : "pill-layers");
  const cameras = popover.getByTestId("cameras-toggle");
  await expect(cameras).toHaveAttribute("aria-pressed", "false");
  await expect(cameras).toContainText("Off");

  const playback = popover.getByTestId("playback-mode");
  await expect(playback).toHaveText("Delayed ~32s");
  await expect(popover.getByTestId("live-mode-toggle")).toHaveAttribute("aria-pressed", "false");
  await popover.getByTestId("live-mode-toggle").click();
  await expect(playback).toHaveText("Live");
  await expect(popover.getByTestId("live-mode-toggle")).toHaveAttribute("aria-pressed", "true");
  await popover.getByTestId("live-mode-toggle").click();
  await expect(playback).toHaveText("Delayed ~32s");

  const darkBefore = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  const styleBefore = await readStyleUrl(page);
  expect(styleBefore).toContain(darkBefore ? "dark-matter" : "positron");

  await popover.getByTestId("theme-toggle").click();
  await expect
    .poll(async () => readStyleUrl(page))
    .toContain(darkBefore ? "positron" : "dark-matter");
  await expect
    .poll(async () =>
      page.evaluate(() => document.documentElement.classList.contains("dark"))
    )
    .toBe(!darkBefore);
  await waitForVehicles(page, 20);

  await popover.getByTestId("theme-toggle").click();
  await expect.poll(async () => readStyleUrl(page)).toContain(darkBefore ? "dark-matter" : "positron");
});

test("cameras toggle reports its pressed state", async ({ page }, testInfo) => {
  const isMobile = Boolean(testInfo.project.use.isMobile);
  await openFixtureApp(page);
  const popover = await openLayers(page, isMobile ? "mobile-layers" : "pill-layers");
  const cameras = popover.getByTestId("cameras-toggle");
  await cameras.click();
  await expect(cameras).toHaveAttribute("aria-pressed", "true");
  await expect(cameras).toContainText("On");
  await cameras.click();
  await expect(cameras).toHaveAttribute("aria-pressed", "false");
});
