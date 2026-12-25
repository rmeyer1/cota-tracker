import { describe, expect, it } from "vitest";
import {
  FOLLOW_MAX_OFFSET_PX,
  FOLLOW_MIN_ZOOM,
  FOLLOW_PITCH_DEG,
  followCameraFor,
  isUserGesture,
  needsFollowRecenter,
  normalizePreFollowPitch,
  screenOffsetPx,
  shouldMaintainFollow,
} from "../../client/src/domain/followMode";

describe("follow mode math", () => {
  it("pitches and zooms in on the vehicle when follow starts", () => {
    expect(followCameraFor({ lon: -83, lat: 39.96 }, 12, 0)).toEqual({
      center: [-83, 39.96],
      zoom: FOLLOW_MIN_ZOOM,
      pitch: FOLLOW_PITCH_DEG,
    });
    expect(followCameraFor({ lon: -83, lat: 39.96 }, 17, 60)).toEqual({
      center: [-83, 39.96],
      zoom: 17,
      pitch: 60,
    });
  });

  it("measures the projected offset from the map center in pixels", () => {
    const canvas = { width: 800, height: 600 };
    expect(screenOffsetPx({ x: 400, y: 300 }, canvas)).toBe(0);
    expect(screenOffsetPx({ x: 412, y: 304 }, canvas)).toBeCloseTo(12.65, 1);
    expect(needsFollowRecenter(FOLLOW_MAX_OFFSET_PX)).toBe(false);
    expect(needsFollowRecenter(FOLLOW_MAX_OFFSET_PX + 1)).toBe(true);
  });

  it("normalizes follow pitch residue without changing a genuine pre-follow tilt", () => {
    expect(normalizePreFollowPitch(FOLLOW_PITCH_DEG)).toBe(0);
    expect(normalizePreFollowPitch(FOLLOW_PITCH_DEG - 0.5)).toBe(0);
    expect(normalizePreFollowPitch(60)).toBe(0);
    expect(normalizePreFollowPitch(20)).toBe(20);
    expect(normalizePreFollowPitch(0)).toBe(0);
    expect(normalizePreFollowPitch(-4)).toBe(0);
    expect(normalizePreFollowPitch(Number.NaN)).toBe(0);
  });

  it("exits follow only for real user gestures, never programmatic moves", () => {
    expect(isUserGesture({ originalEvent: new Event("pointerdown") })).toBe(true);
    expect(isUserGesture({})).toBe(false);
    expect(isUserGesture(null)).toBe(false);
    expect(shouldMaintainFollow(true, {})).toBe(true);
    expect(shouldMaintainFollow(true, { originalEvent: {} })).toBe(false);
    expect(shouldMaintainFollow(false, {})).toBe(false);
  });
});
