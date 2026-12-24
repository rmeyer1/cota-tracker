import { describe, expect, it } from "vitest";
import { formatDistance } from "@/lib/utils";

describe("formatDistance", () => {
  it("renders short distances in feet", () => {
    expect(formatDistance(0)).toBe("< 100 ft");
    expect(formatDistance(30.48)).toBe("100 ft");
  });

  it("renders mile-scale distances", () => {
    expect(formatDistance(1609.344)).toBe("1.0 mi");
    expect(formatDistance(1609.344 * 12)).toBe("12 mi");
  });
});
