import { describe, expect, it } from "vitest";
import {
  MAX_SPEED,
  MIN_SPEED,
  normalizeSpeed,
  parseSourceParams,
} from "../../client/src/transport/sourceParams";

describe("source query parsing", () => {
  it("defaults to live at 1x", () => {
    expect(parseSourceParams("", "#/")).toEqual({ source: "live", speed: 1, loop: false });
  });

  it("selects fixture playback from query string", () => {
    expect(parseSourceParams("?source=fixture", "#/")).toEqual({
      source: "fixture",
      speed: 1,
      loop: false,
    });
  });

  it("reads source, speed and loop from hash routes", () => {
    expect(parseSourceParams("", "#/?source=fixture&speed=10&loop=1")).toEqual({
      source: "fixture",
      speed: 10,
      loop: true,
    });
  });

  it("clamps speed to safe bounds and falls back to 1x", () => {
    expect(normalizeSpeed("0")).toBe(1);
    expect(normalizeSpeed("-2")).toBe(1);
    expect(normalizeSpeed("abc")).toBe(1);
    expect(normalizeSpeed(0.0001)).toBe(MIN_SPEED);
    expect(normalizeSpeed(999999)).toBe(MAX_SPEED);
    expect(parseSourceParams("?source=fixture&speed=0.01", "").speed).toBe(MIN_SPEED);
  });

  it("treats unknown sources as live", () => {
    expect(parseSourceParams("?source=tape", "").source).toBe("live");
  });
});
