import { test, expect } from "../support/test";
import { openFixtureApp } from "../support/navigation";
import { readVehicleFeatures, waitForVehicles } from "../support/map";

test("vehicles appear from fixtures and move over time", async ({ page }) => {
  await openFixtureApp(page);
  const initial = await waitForVehicles(page, 20);
  expect(initial.length).toBeGreaterThanOrEqual(20);

  const start = new Map(initial.map((vehicle) => [vehicle.id, vehicle.coordinates]));
  await expect
    .poll(
      async () => {
        const current = await readVehicleFeatures(page);
        return current.filter((vehicle) => {
          const before = start.get(vehicle.id);
          if (!before) return false;
          return (
            Math.abs(vehicle.coordinates[0] - before[0]) > 0.00001 ||
            Math.abs(vehicle.coordinates[1] - before[1]) > 0.00001
          );
        }).length;
      },
      { timeout: 10_000 }
    )
    .toBeGreaterThan(0);
});

test("vehicles keep rendering when reduced motion is requested", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openFixtureApp(page);
  const vehicles = await waitForVehicles(page, 20);
  expect(vehicles.length).toBeGreaterThanOrEqual(20);
});
