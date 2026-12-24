import { describe, expect, it } from "vitest";
import {
  createClockSkewEstimator,
  parseHttpDate,
  readResponseHeader,
} from "../../client/src/transport/clockSkew";

describe("clock skew estimation", () => {
  it("uses the median of the last five server-minus-client samples", () => {
    const estimator = createClockSkewEstimator(5);
    for (const skew of [50, 100, 150, 200, 250]) {
      estimator.add(1_000 + skew, 1_000);
    }
    expect(estimator.medianSkewMs()).toBe(150);
    estimator.add(1_000, 1_000);
    estimator.add(1_500, 1_000);
    expect(estimator.sampleCount()).toBe(5);
    // Window is now [150, 200, 250, 0, 500] -> sorted median 200.
    expect(estimator.medianSkewMs()).toBe(200);
  });

  it("ignores unusable samples and resets cleanly", () => {
    const estimator = createClockSkewEstimator(3);
    estimator.add(0, 100);
    estimator.add(Number.NaN, 100);
    estimator.add(100, 0);
    expect(estimator.sampleCount()).toBe(0);
    estimator.add(900, 1_000);
    expect(estimator.medianSkewMs()).toBe(-100);
    estimator.reset();
    expect(estimator.sampleCount()).toBe(0);
    expect(estimator.medianSkewMs()).toBe(0);
  });

  it("parses HTTP Date headers and tolerates missing headers", () => {
    expect(parseHttpDate("Wed, 24 Dec 2026 04:27:02 GMT")).toBe(
      Date.parse("Wed, 24 Dec 2026 04:27:02 GMT")
    );
    expect(parseHttpDate("not-a-date")).toBeNull();
    expect(parseHttpDate(null)).toBeNull();
    expect(readResponseHeader({ headers: { get: () => "x" } }, "etag")).toBe("x");
    expect(readResponseHeader(null, "etag")).toBeNull();
  });
});
