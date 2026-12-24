import { describe, expect, it } from "vitest";
import { createSourceForLocation } from "../../client/src/transport";
import { fixtureSnapshots } from "../../client/src/transport/fixtureSnapshots";
import { FakeClock } from "./helpers/fakeClock";

describe("source selection", () => {
  it("creates a fixture source from ?source=fixture with no other wiring", () => {
    const source = createSourceForLocation("?source=fixture&speed=5", "#/");
    expect(source.kind).toBe("fixture");
  });

  it("creates a live source by default", () => {
    const source = createSourceForLocation("", "#/");
    expect(source.kind).toBe("live");
  });

  it("creates a fixture source when the query lives in the hash route", () => {
    const source = createSourceForLocation("", "#/?source=fixture");
    expect(source.kind).toBe("fixture");
  });

  it("replays all snapshots deterministically through the location factory", () => {
    const clock = new FakeClock();
    const source = createSourceForLocation("?source=fixture&speed=10", "#/", {
      fixture: { clock },
    });
    const feedTimes: number[] = [];
    const unsubscribe = source.subscribe((snapshot) => feedTimes.push(snapshot.feedTime));
    clock.advance(10 * 60 * 1000);
    expect(feedTimes).toEqual(fixtureSnapshots.map((snapshot) => snapshot.feedTime));
    unsubscribe();
  });
});
