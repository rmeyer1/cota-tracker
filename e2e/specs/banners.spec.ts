import { test, expect } from "../support/test";
import { openFixtureApp } from "../support/navigation";
import {
  FRESHNESS_PILL,
  OFFLINE_BANNER,
  STALE_BANNER,
  staleSnapshotPayload,
} from "../support/feed";

test("offline banner appears when the browser goes offline and clears when back online", async ({
  page,
}) => {
  await openFixtureApp(page);
  await page.context().setOffline(true);
  const offline = page.locator(OFFLINE_BANNER);
  await expect(offline).toBeVisible();
  await expect(offline).toContainText("You are offline");
  await expect(offline).toContainText("Showing the last known positions");

  await page.context().setOffline(false);
  await expect(offline).toHaveCount(0);
});

test("live feed with a fresh snapshot reports live and stale snapshots show the stale banner", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("tracker-page")).toBeVisible();
  const pill = page.locator(FRESHNESS_PILL).first();
  await expect(pill).toHaveAttribute("data-state", "live");
  await expect(pill).toContainText("Live · updated");
  await expect(page.locator(STALE_BANNER)).toHaveCount(0);
  await expect(page.getByTestId("live-count")).toContainText("26");

  await page.route("**/api/v2/vehicles*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(staleSnapshotPayload(300)),
    })
  );
  await page.reload();
  await expect(page.getByTestId("tracker-page")).toBeVisible();
  const stale = page.locator(STALE_BANNER);
  await expect(stale).toBeVisible();
  await expect(stale).toContainText("Feed is stale");
  await expect(stale).toContainText("Last update 5m ago");
  await expect(page.locator(FRESHNESS_PILL).first()).toHaveAttribute("data-state", "stale");
  await expect(page.locator(FRESHNESS_PILL).first()).toContainText("Stale · updated 5m ago");
});
