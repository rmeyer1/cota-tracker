import { describe, expect, it } from "vitest";
import { fixtureShapeBundle, fixtureTripMap } from "../../client/src/transport/fixtureStatic";

describe("fixture static bundle", () => {
  it("loads the committed shape bundle and trip map", () => {
    expect(fixtureShapeBundle.v).toBe(2);
    expect(Object.keys(fixtureShapeBundle.shapes).length).toBeGreaterThan(0);
    expect(Object.keys(fixtureTripMap).length).toBeGreaterThan(0);
  });
});
