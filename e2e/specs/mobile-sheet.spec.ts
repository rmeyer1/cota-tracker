import { test, expect, type Page } from "../support/test";
import { openFixtureApp } from "../support/navigation";

/** Slow pointer drag so release velocity stays under the sheet's snap threshold. */
const DRAG_STEPS = 8;
const STEP_DELAY_MS = 90;

/** Waits until the sheet's height transition has settled so bounding boxes are stable. */
async function waitForSheetSettled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const sheet = document.querySelector<HTMLElement>('[data-testid="mobile-sheet"]');
    if (!sheet) throw new Error("mobile sheet not found");
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const deadline = performance.now() + 5_000;
    // Two frames let a freshly committed detent change start its CSS height transition.
    await frame();
    await frame();
    for (;;) {
      if (performance.now() > deadline) throw new Error("mobile sheet did not settle");
      const running = () => sheet.getAnimations().some((a) => a.playState === "running");
      if (!running()) {
        const first = sheet.getBoundingClientRect().height;
        await frame();
        const second = sheet.getBoundingClientRect().height;
        if (Math.abs(first - second) < 0.5 && !running()) return;
      }
      await frame();
    }
  });
}

async function dragHandle(page: Page, deltaY: number): Promise<void> {
  const sheet = page.getByTestId("mobile-sheet");
  const handle = page.getByTestId("sheet-handle");
  await waitForSheetSettled(page);
  const detent = await sheet.getAttribute("data-detent");
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  const before = await sheet.boundingBox();
  expect(before).not.toBeNull();
  const x = box!.x + box!.width / 2;
  const y = box!.y + box!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(sheet).toHaveAttribute("data-dragging", "true");
  for (let step = 1; step <= DRAG_STEPS; step += 1) {
    await page.mouse.move(x, y + (deltaY * step) / DRAG_STEPS);
    await page.waitForTimeout(STEP_DELAY_MS);
  }
  const during = await sheet.boundingBox();
  expect(during).not.toBeNull();
  const growth = during!.height - before!.height;
  if (deltaY < 0 && detent !== "full") expect(growth).toBeGreaterThan(20);
  if (deltaY > 0 && detent !== "peek") expect(growth).toBeLessThan(-20);
  await page.mouse.up();
  await expect(sheet).toHaveAttribute("data-dragging", "false");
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
    // Wait for the height transition to finish before pressing ArrowDown; otherwise the
    // handle is still mid-flight and a stray keypress lands on the focused search input.
    await waitForSheetSettled(page);
    const handle = page.getByTestId("sheet-handle");
    await handle.focus();
    await page.keyboard.press("ArrowDown");
    await expect(sheet).toHaveAttribute("data-detent", "mid");
    await dragHandle(page, 180);
    await expect(sheet).toHaveAttribute("data-detent", "peek");
  });
});
