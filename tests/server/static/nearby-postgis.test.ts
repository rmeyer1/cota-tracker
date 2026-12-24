import { describe, expect, it } from "vitest";
import path from "node:path";
import { findNearbyStops, NEARBY_LIMIT } from "../../../server/static/nearby";
import { loadStaticSnapshotFromDir } from "../../../server/static/snapshot";
import type { StopsIndex } from "../../../server/static/stops";

const currentDir = path.resolve(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "gtfs-current");
const snapshot = loadStaticSnapshotFromDir(currentDir)!;

// WGS84 inverse (Vincenty) matches PostGIS geography ST_Distance's spheroid
// model to well under a millimeter at city scale.
function geodesicMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = 6_378_137;
  const f = 1 / 298.257223563;
  const b = (1 - f) * a;
  const rad = Math.PI / 180;
  const u1 = Math.atan((1 - f) * Math.tan(lat1 * rad));
  const u2 = Math.atan((1 - f) * Math.tan(lat2 * rad));
  const sU1 = Math.sin(u1);
  const cU1 = Math.cos(u1);
  const sU2 = Math.sin(u2);
  const cU2 = Math.cos(u2);
  const L = (lon2 - lon1) * rad;
  let lambda = L;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let cos2Alpha = 0;
  let cos2SigmaM = 0;
  let sinAlpha = 0;
  for (let i = 0; i < 200; i++) {
    const sL = Math.sin(lambda);
    const cL = Math.cos(lambda);
    sinSigma = Math.hypot(cU2 * sL, cU1 * sU2 - sU1 * cU2 * cL);
    if (sinSigma === 0) return 0;
    cosSigma = sU1 * sU2 + cU1 * cU2 * cL;
    sigma = Math.atan2(sinSigma, cosSigma);
    sinAlpha = (cU1 * cU2 * sL) / sinSigma;
    cos2Alpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cos2Alpha !== 0 ? cosSigma - (2 * sU1 * sU2) / cos2Alpha : 0;
    const C = (f / 16) * cos2Alpha * (4 + f * (4 - 3 * cos2Alpha));
    const next =
      L +
      (1 - C) *
        f *
        sinAlpha *
        (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
    if (Math.abs(next - lambda) < 1e-12) {
      lambda = next;
      break;
    }
    lambda = next;
  }
  const uSq = (cos2Alpha * (a * a - b * b)) / (b * b);
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma =
    B *
    sinSigma *
    (cos2SigmaM +
      (B / 4) *
        (cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
          (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
  return b * A * (sigma - deltaSigma);
}

function postgisNearby(index: StopsIndex, lat: number, lon: number, radiusKm: number) {
  return Object.values(index)
    .map((stop) => ({ ...stop, distance: geodesicMeters(lat, lon, stop.stopLat, stop.stopLon) }))
    .filter((stop) => stop.distance <= radiusKm * 1000)
    .sort((a, b) => a.distance - b.distance || a.stopId.localeCompare(b.stopId))
    .slice(0, NEARBY_LIMIT);
}

const FIXED_COORDS: Array<[number, number, number, string]> = [
  [39.9612, -82.9988, 0.5, "STAHIGW"],
  [39.956658, -82.779026, 0.5, "HANMAIN"],
  [40.0, -83.0, 1.0, "SUM15TS"],
  [39.960323, -82.999338, 0.5, "STAHIGW"],
];

describe("findNearbyStops against PostGIS geography reference", () => {
  it("matches fixed-coordinate ordering and limit 20", () => {
    for (const [lat, lon, radius, firstId] of FIXED_COORDS) {
      const actual = findNearbyStops(snapshot.stopsIndex, lat, lon, radius);
      const expected = postgisNearby(snapshot.stopsIndex, lat, lon, radius);
      const label = `${lat},${lon},${radius}`;
      expect(actual.map((stop) => stop.stopId), label).toEqual(
        expected.map((stop) => stop.stopId),
      );
      expect(actual.length, label).toBeLessThanOrEqual(NEARBY_LIMIT);
      expect(actual[0]?.stopId, label).toBe(firstId);
    }
  });

  it("matches PostGIS distances within the spherical-vs-spheroid tolerance", () => {
    for (const [lat, lon, radius] of FIXED_COORDS) {
      const actual = findNearbyStops(snapshot.stopsIndex, lat, lon, radius);
      const expected = postgisNearby(snapshot.stopsIndex, lat, lon, radius);
      actual.forEach((stop, index) => {
        const diff = Math.abs(stop.distance - expected[index].distance);
        expect(diff, `${stop.stopId} @ ${lat},${lon}`).toBeLessThan(2.5);
      });
    }
  });
});
