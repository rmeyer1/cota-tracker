import { test, expect } from "../support/test";
import { openFixtureApp } from "../support/navigation";

const DRAG_STEPS = 40;
const STEP_DELAY_MS = 20;

/** Slow pointer drag so release velocity stays under the sheet's snap threshold. */
async function dragHandle(page: import("@playwright/test").Page, deltaY: number): Promise<void> {
  const handle = page.getByTestId("sheet-handle");
  await page.waitForTimeout(350);
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const x = box!.x + box!.width / 2;
  const y = box!.y + box!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= DRAG_STEPS; step += 1) {
    await page.mouse.move(x, y + (deltaY * step) / DRAG_STEPS);
    await page.waitForTimeout(STEP_DELAY_MS);
  }
  await page.mouse.up();
  await page.waitForTimeout(350);
}

test.describe("mobile bottom sheet", () => {
  test("keyboard detents move between peek, mid and full", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.use.isMobile, "mobile sheet renders on mobile");
    await openFixtureApp(page);
    const sheet = page.getByTestId("mobile-sheet");
    const handle = page.getByTestId("sheet-handle");
    await expect(sheet).toHaveAttribute("data-detent", "peek");
    await expect(handle).toHaveAttribute("aria-valuenow", "0");

    await handle.focus();
    await page.keyboard.press("ArrowUp");
    await expect(sheet).toHaveAttribute("data-detent", "mid");
    await expect(handle).toHaveAttribute("aria-valuenow", "1");
    await page.keyboard.press("ArrowUp");
    await expect(sheet).toHaveAttribute("data-detent", "full");
    await expect(handle).toHaveAttribute("aria-valuenow", "2");
    await page.keyboard.press("ArrowDown");
    await expect(sheet).toHaveAttribute("data-detent", "mid");
    await page.keyboard.press("ArrowDown");
    await expect(sheet).toHaveAttribute("data-detent", "peek");
    await page.keyboard.press("End");
    await expect(sheet).toHaveAttribute("data-detent", "full");
    await page.keyboard.press("Home");
    await expect(sheet).toHaveAttribute("data-detent", "peek");
  });

  test("dragging the handle snaps between detents", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.use.isMobile, "mobile sheet renders on mobile");
    await openFixtureApp(page);
    const sheet = page.getByTestId("mobile-sheet");
    await expect(sheet).toHaveAttribute("data-detent", "peek");

    await dragHandle(page, -200);
    await expect(sheet).toHaveAttribute("data-detent", "mid");
    await dragHandle(page, 200);
    await expect(sheet).toHaveAttribute("data-detent", "peek");
    await dragHandle(page, -200);
    await expect(sheet).toHaveAttribute("data-detent", "mid");
    await dragHandle(page, -260);
    await expect(sheet).toHaveAttribute("data-detent", "full");

    // At full detent the handle sits beneath the search overlay, so return via keyboard.
    const handle = page.getByTestId("sheet-handle");
    await handle.focus();
    await page.keyboard.press("ArrowDown");
    await expect(sheet).toHaveAttribute("data-detent", "mid");
    await dragHandle(page, 180);
    await expect(sheet).toHaveAttribute("data-detent", "peek");
  });
});
