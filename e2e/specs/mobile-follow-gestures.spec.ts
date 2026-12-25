import { test, expect, type Page } from "../support/test";
import { openBusesTab, openFixtureApp } from "../support/navigation";
import { readCamera, waitForVehicles } from "../support/map";
import { createTouchGestures, findMapAnchor, type Point } from "../support/gestures";

const VIEWPORTS = [
  { name: "390x844", width: 390, height: 844 },
  { name: "360x640", width: 360, height: 640 },
];

type Camera = Awaited<ReturnType<typeof readCamera>>;

function centerDistanceDeg(a: Camera, b: Camera): number {
  const dLat = a.center[1] - b.center[1];
  const dLon = (a.center[0] - b.center[0]) * Math.cos((b.center[1] * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

async function openVehicleDetail(
  page: Page,
  viewport: { width: number; height: number }
): Promise<Camera> {
  await page.setViewportSize(viewport);
  await openFixtureApp(page);
  await waitForVehicles(page, 20);
  await openBusesTab(page, true);
  await page.getByTestId("vehicle-list-item-11316").click();
  await expect(page.getByTestId("vehicle-detail-card")).toBeVisible();
  const baseline = await readCamera(page);
  expect(baseline.pitch).toBeLessThan(10);
  return baseline;
}

async function enterFollow(page: Page): Promise<Camera> {
  const follow = page.getByTestId("vehicle-follow");
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
    .toBeGreaterThanOrEqual(55);
  const camera = await readCamera(page);
  expect(camera.zoom).toBeGreaterThanOrEqual(15.5);
  return camera;
}

async function expectFlatAndStable(page: Page): Promise<Camera> {
  await expect
    .poll(async () => (await readCamera(page)).pitch, { timeout: 8_000 })
    .toBeLessThan(10);
  const settled = await readCamera(page);
  await page.waitForTimeout(700);
  const later = await readCamera(page);
  expect(centerDistanceDeg(settled, later), "no late camera restore").toBeLessThan(1e-5);
  expect(Math.abs(later.zoom - settled.zoom), "no late zoom restore").toBeLessThan(0.01);
  expect(later.pitch).toBeLessThan(10);
  expect(Math.abs(later.bearing)).toBeLessThan(0.5);
  return later;
}

async function dragAnchor(page: Page, anchor: Point, dx: number, dy: number): Promise<void> {
  const gestures = await createTouchGestures(page);
  try {
    await gestures.drag(
      { x: anchor.x - dx / 2, y: anchor.y - dy / 2 },
      { x: anchor.x + dx / 2, y: anchor.y + dy / 2 }
    );
  } finally {
    await gestures.dispose();
  }
}

test.describe("mobile follow gestures", () => {
  for (const viewport of VIEWPORTS) {
    test(`touch drag exits follow, restores flat pitch and keeps pan/zoom usable at ${viewport.name}`, async ({
      page,
    }, testInfo) => {
      test.skip(!testInfo.project.use.isMobile, "touch gestures run on mobile");
      const baseline = await openVehicleDetail(page, viewport);
      const followCam = await enterFollow(page);
      const anchor = await findMapAnchor(page);
      const follow = page.getByTestId("vehicle-follow");
      const gestures = await createTouchGestures(page);

      await gestures.drag(
        { x: anchor.x, y: anchor.y - 20 },
        { x: anchor.x, y: anchor.y + 50 }
      );
      await expect(follow).toHaveAttribute("aria-pressed", "false", { timeout: 8_000 });
      const afterDrag = await expectFlatAndStable(page);
      expect(centerDistanceDeg(afterDrag, followCam), "drag center is kept").toBeGreaterThan(0.0005);
      expect(centerDistanceDeg(afterDrag, baseline), "center is not restored to saved view").toBeGreaterThan(0.05);
      expect(afterDrag.zoom).toBeCloseTo(followCam.zoom, 1);

      await gestures.drag(
        { x: anchor.x - 40, y: anchor.y },
        { x: anchor.x + 40, y: anchor.y }
      );
      await expect
        .poll(async () => centerDistanceDeg(await readCamera(page), afterDrag), { timeout: 8_000 })
        .toBeGreaterThan(0.0002);
      const afterPan = await readCamera(page);
      expect(afterPan.pitch).toBeLessThan(10);
      expect(Math.abs(afterPan.bearing)).toBeLessThan(0.5);

      await gestures.pinch(anchor, 28, 72, 0, 25);
      await expect
        .poll(async () => (await readCamera(page)).zoom, { timeout: 8_000 })
        .toBeGreaterThan(afterPan.zoom + 0.5);
      const afterTwist = await readCamera(page);
      expect(afterTwist.pitch, "pinch does not pitch the map").toBeLessThan(10);
      expect(Math.abs(afterTwist.bearing), "rotation gestures stay disabled").toBeLessThan(0.5);
      await gestures.dispose();
    });

    test(`pinch exits follow and keeps the pinched zoom at ${viewport.name}`, async ({
      page,
    }, testInfo) => {
      test.skip(!testInfo.project.use.isMobile, "touch gestures run on mobile");
      const baseline = await openVehicleDetail(page, viewport);
      const followCam = await enterFollow(page);
      const anchor = await findMapAnchor(page);
      const follow = page.getByTestId("vehicle-follow");
      const gestures = await createTouchGestures(page);

      await gestures.pinch(anchor, 26, 72);
      await expect(follow).toHaveAttribute("aria-pressed", "false", { timeout: 8_000 });
      const afterPinch = await expectFlatAndStable(page);
      expect(afterPinch.zoom, "pinched zoom is kept").toBeGreaterThan(followCam.zoom + 0.5);
      expect(centerDistanceDeg(afterPinch, followCam), "pinched center is kept").toBeLessThan(0.03);
      expect(centerDistanceDeg(afterPinch, baseline), "center is not restored to saved view").toBeGreaterThan(0.05);

      await gestures.drag(
        { x: anchor.x - 30, y: anchor.y },
        { x: anchor.x + 30, y: anchor.y }
      );
      await expect
        .poll(async () => centerDistanceDeg(await readCamera(page), afterPinch), { timeout: 8_000 })
        .toBeGreaterThan(0.0001);
      const afterPan = await readCamera(page);
      expect(afterPan.pitch).toBeLessThan(10);
      expect(Math.abs(afterPan.bearing)).toBeLessThan(0.5);
      await gestures.dispose();
    });
  }
});
