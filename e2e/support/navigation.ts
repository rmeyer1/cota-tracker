import { expect, type Page } from "@playwright/test";

export const FIXTURE_URL = "/?source=fixture&loop=1&speed=200";

export async function openFixtureApp(page: Page): Promise<void> {
  await page.goto(FIXTURE_URL);
  await expect(page.getByTestId("tracker-page")).toBeVisible();
  await expect(page.getByTestId("bus-map").locator("canvas.maplibregl-canvas")).toBeVisible();
  await expect(page.getByTestId("map-ready")).toBeAttached();
}

export async function openLayers(page: Page, testId: "pill-layers" | "mobile-layers"): Promise<ReturnType<Page["locator"]>> {
  await page.getByTestId(testId).click();
  const popover = page.locator('[data-testid="layers-popover"]:visible');
  await expect(popover).toBeVisible();
  return popover;
}

export async function openBusesTab(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    const handle = page.getByTestId("sheet-handle");
    await handle.focus();
    await page.keyboard.press("ArrowUp");
    await page.getByTestId("sheet-tab-buses").click();
  } else {
    await page.getByTestId("panel-tab-buses").click();
  }
}

export async function openRoutesTab(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) {
    const handle = page.getByTestId("sheet-handle");
    await handle.focus();
    await page.keyboard.press("ArrowUp");
    await page.getByTestId("sheet-tab-routes").click();
  } else {
    await page.getByTestId("panel-tab-routes").click();
  }
}
