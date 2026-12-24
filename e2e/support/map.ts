import { expect, type Page } from "@playwright/test";

export interface VehicleFeatureSnapshot {
  id: string;
  routeId: string;
  coordinates: [number, number];
  selected: boolean;
  dimmed: boolean;
}

/** Reads the vehicle GeoJSON written by the GPU layer via the e2e map bridge. */
export async function readVehicleFeatures(page: Page): Promise<VehicleFeatureSnapshot[]> {
  return page.evaluate(async () => {
    const map = window.__cotaE2E?.map;
    const source = map?.getSource("cota-vehicles") as
      | { getData?: () => Promise<{ features?: Array<Record<string, any>> }> }
      | undefined;
    if (!source?.getData) return [];
    const data = await source.getData();
    return (data.features ?? []).map((feature) => ({
      id: String(feature.properties?.id ?? ""),
      routeId: String(feature.properties?.routeId ?? ""),
      coordinates: feature.geometry.coordinates as [number, number],
      selected: feature.properties?.selected === 1,
      dimmed: feature.properties?.dimmed === 1,
    }));
  });
}

export async function waitForVehicles(page: Page, minCount = 1): Promise<VehicleFeatureSnapshot[]> {
  await expect
    .poll(async () => (await readVehicleFeatures(page)).length, { timeout: 10_000 })
    .toBeGreaterThanOrEqual(minCount);
  return readVehicleFeatures(page);
}

export async function readCamera(page: Page): Promise<{
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}> {
  return page.evaluate(() => {
    const map = window.__cotaE2E.map;
    const center = map.getCenter();
    return {
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    };
  });
}

export async function readStyleUrl(page: Page): Promise<string> {
  return page.evaluate(() => window.__cotaE2E.map.getStyleUrl() ?? "");
}

/** MapLibre's canvas is WebGL, so real clicks use projected feature coordinates. */
export async function clickVehicleOnMap(page: Page, vehicleId: string): Promise<void> {
  const point = await page.evaluate((id) => {
    const map = window.__cotaE2E.map;
    return new Promise<{ x: number; y: number } | null>((resolve) => {
      const source = map.getSource("cota-vehicles") as any;
      source
        .getData()
        .then((data: any) => {
          const feature = data.features?.find((f: any) => f.properties?.id === id);
          if (!feature) return resolve(null);
          const projected = map.project(feature.geometry.coordinates);
          const rect = map.getCanvas().getBoundingClientRect();
          resolve({ x: rect.left + projected.x, y: rect.top + projected.y });
        })
        .catch(() => resolve(null));
    });
  }, vehicleId);
  expect(point, `vehicle ${vehicleId} should be projected on the map`).not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
}

export interface RouteShapeFeature {
  routeId: string;
  color: string;
  geometryType: string;
  coordinates: unknown;
}

/** Reads a GeoJSON route layer (selected core, casing or stops) from the map bridge. */
export async function readRouteFeatures(
  page: Page,
  sourceId: "cota-route-core" | "cota-route-casing" | "cota-route-stops"
): Promise<RouteShapeFeature[]> {
  return page.evaluate(async (id) => {
    const map = window.__cotaE2E?.map;
    const source = map?.getSource(id) as
      | { getData?: () => Promise<{ features?: Array<Record<string, any>> }> }
      | undefined;
    if (!source?.getData) return [];
    const data = await source.getData();
    return (data.features ?? []).map((feature) => ({
      routeId: String(feature.properties?.routeId ?? feature.properties?.stopId ?? ""),
      color: String(feature.properties?.color ?? ""),
      geometryType: String(feature.geometry?.type ?? ""),
      coordinates: feature.geometry?.coordinates,
    }));
  }, sourceId);
}
