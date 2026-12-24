import { describe, expect, it } from "vitest";
import { deriveFeedBanners } from "../../client/src/domain/feedStatus";
import type { Freshness } from "../../client/src/domain/freshness";

function freshness(state: Freshness["state"], ageSeconds = 12): Freshness {
  const updatedText = ageSeconds < 60 ? `${ageSeconds}s ago` : `${Math.floor(ageSeconds / 60)}m ago`;
  const prefix = state === "live" ? "Live" : state === "stale" ? "Stale" : "Offline";
  return { ageSeconds, state, updatedText, label: `${prefix} · updated ${updatedText}` };
}

const base = {
  freshness: freshness("live"),
  vehicleCount: 12,
  hasSnapshot: true,
  online: true,
  error: null,
};

describe("feed status banners", () => {
  it("stays silent when live with vehicles and no errors", () => {
    expect(deriveFeedBanners(base)).toEqual([]);
  });

  it("reports offline when the browser is offline", () => {
    const banners = deriveFeedBanners({ ...base, online: false });
    expect(banners.map((b) => b.id)).toEqual(["offline"]);
    expect(banners[0].tone).toBe("danger");
    expect(banners[0].title).toBe("You are offline");
  });

  it("reports offline when the transport freshness is offline", () => {
    const banners = deriveFeedBanners({ ...base, freshness: freshness("offline", 120) });
    expect(banners.map((b) => b.id)).toEqual(["offline"]);
    expect(banners[0].title).toBe("Feed offline");
  });

  it("reports stale with the last update age", () => {
    const banners = deriveFeedBanners({ ...base, freshness: freshness("stale", 125) });
    expect(banners).toHaveLength(1);
    expect(banners[0].id).toBe("stale");
    expect(banners[0].detail).toContain("2m ago");
  });

  it("reports empty when a snapshot arrives with zero vehicles", () => {
    const banners = deriveFeedBanners({ ...base, vehicleCount: 0 });
    expect(banners.map((b) => b.id)).toEqual(["empty"]);
    expect(banners[0].tone).toBe("info");
  });

  it("does not report empty before the first snapshot", () => {
    expect(deriveFeedBanners({ ...base, hasSnapshot: false, vehicleCount: 0 })).toEqual([]);
  });

  it("surfaces load errors alongside offline state", () => {
    const banners = deriveFeedBanners({
      ...base,
      online: false,
      error: "Routes could not be loaded.",
    });
    expect(banners.map((b) => b.id)).toEqual(["offline", "error"]);
  });
});
