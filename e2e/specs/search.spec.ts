import { test, expect } from "../support/test";
import { openFixtureApp } from "../support/navigation";

test("slash focuses search and Enter selects a route", async ({ page }) => {
  await openFixtureApp(page);
  const input = page.getByTestId("global-search");
  await page.keyboard.press("/");
  await expect(input).toBeFocused();
  await page.keyboard.type("Kenny");
  await expect(page.getByTestId("search-results")).toBeVisible();
  const routeOption = page.getByTestId("search-route-001");
  await expect(routeOption).toBeVisible();
  await expect(routeOption).toContainText("KENNY/LIVINGSTON");
  await page.keyboard.press("Enter");
  await expect(input).toHaveValue("");
  await expect(page.getByTestId("selection-announcer")).toHaveText("Route 1 selected.");
});

test("search finds a stop and opens its arrival card", async ({ page }) => {
  await openFixtureApp(page);
  await page.keyboard.press("/");
  await page.keyboard.type("HANSON");
  const stopOption = page.getByTestId("search-stop-HANMAIN");
  await expect(stopOption).toBeVisible();
  await stopOption.click();
  await expect(page.getByTestId("stop-eta-card")).toBeVisible();
  await expect(page.getByTestId("stop-eta-title")).toHaveText("HANSON ST & E MAIN ST");
  await expect(page.getByTestId("selection-announcer")).toContainText(
    "Selected stop HANSON ST & E MAIN ST."
  );
});

test("search shows an empty state for an unmatched query and Escape clears it", async ({ page }) => {
  await openFixtureApp(page);
  const input = page.getByTestId("global-search");
  await page.keyboard.press("/");
  await page.keyboard.type("zzzz-no-match");
  await expect(page.getByTestId("search-empty")).toHaveText("No matches.");
  await page.keyboard.press("Escape");
  await expect(input).toHaveValue("");
  await expect(page.getByTestId("search-results")).toHaveCount(0);
});
