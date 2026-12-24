import { test, expect, type Page } from "../support/test";
import { openBusesTab, openFixtureApp } from "../support/navigation";
import { readCamera, waitForVehicles } from "../support/map";

const VIEWPORTS = [
  { name: "390x844", width: 390, height: 844 },
  { name: "360x640", width: 360, height: 640 },
];

const FOOTER = 148; // peek sheet height

async function expectTappableInViewport(
  page: Page,
  testId: string,
  viewport: { width: number; height: number }
): Promise<void> {
  const box = await page.getByTestId(testId).boundingBox();
  expect(box, `${testId} should have a bounding box`).not.toBeNull();
  expect(box!.y, `${testId} top inside viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.x, `${testId} left inside viewport`).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height, `${testId} bottom inside viewport`).toBeLessThanOrEqual(
    viewport.height
  );
  expect(box!.x + box!.width, `${testId} right inside viewport`).toBeLessThanOrEqual(
    viewport.width
  );
  expect(box!.height, `${testId} touch height`).toBeGreaterThanOrEqual(44);
  expect(box!.width, `${testId} touch width`).toBeGreaterThanOrEqual(44);
}

test.describe("mobile follow exit", () => {
  for (const viewport of VIEWPORTS) {
    test(`follow exits from a visible control at ${viewport.name}`, async ({
      page,
    }, testInfo) => {
      test.skip(!testInfo.project.use.isMobile, "mobile sheet renders on mobile");
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openFixtureApp(page);
      await waitForVehicles(page, 20);
      await openBusesTab(page, true);
      await page.getByTestId("vehicle-list-item-11316").click();

      const card = page.getByTestId("vehicle-detail-card");
      await expect(card).toBeVisible();
      const nextStopRows = page.getByTestId("vehicle-next-stops").locator("li");
      await expect(nextStopRows.first()).toBeVisible();
      expect(await nextStopRows.count()).toBeGreaterThanOrEqual(4);

      const dock = await page.getByTestId("detail-dock").boundingBox();
      expect(dock, "detail dock visible").not.toBeNull();
      expect(dock!.y, "dock clears the search field").toBeGreaterThanOrEqual(100);
      expect(dock!.y + dock!.height, "dock sits above the peek sheet").toBeLessThanOrEqual(
        viewport.height - FOOTER
      );

      const follow = page.getByTestId("vehicle-follow");
      await expect(follow).toHaveAttribute("aria-pressed", "false");
      await expectTappableInViewport(page, "vehicle-follow", viewport);
      await expectTappableInViewport(page, "vehicle-detail-close", viewport);

      const baseline = await readCamera(page);
      expect(baseline.pitch).toBeLessThan(10);

      await follow.click();
      await expect(follow).toHaveAttribute("aria-pressed", "true");
      await expect(follow).toContainText("Following");
      await expect
        .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
        .toBeGreaterThanOrEqual(55);
      await expectTappableInViewport(page, "vehicle-follow", viewport);
      await expectTappableInViewport(page, "vehicle-detail-close", viewport);

      // Tapping the Follow toggle again is the visible exit from follow mode.
      await follow.click();
      await expect(follow).toHaveAttribute("aria-pressed", "false");
      await expect(follow).toContainText("Follow");
      await expect
        .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
        .toBeLessThan(10);
      await expect
        .poll(async () => (await readCamera(page)).zoom, { timeout: 8_000 })
        .toBeLessThanOrEqual(baseline.zoom + 0.5);
      await expect(page.getByTestId("selection-announcer")).toHaveText(
        "Selected bus 11316 on route 1 toward 1 KENNY TO DOWNTOWN."
      );

      // Re-enter follow, then leave via the always-reachable card close button.
      await follow.click();
      await expect(follow).toHaveAttribute("aria-pressed", "true");
      await expectTappableInViewport(page, "vehicle-detail-close", viewport);
      await page.getByTestId("vehicle-detail-close").click();
      await expect(card).toHaveCount(0);
      await expect(follow).toHaveCount(0);
      await expect
        .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
        .toBeLessThan(10);
    });
  }
});
