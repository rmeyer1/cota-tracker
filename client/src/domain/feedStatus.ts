import type { Freshness } from "./freshness";

export type FeedBannerId = "offline" | "stale" | "empty" | "error";
export type FeedBannerTone = "danger" | "warn" | "info";

export interface FeedBanner {
  id: FeedBannerId;
  tone: FeedBannerTone;
  title: string;
  detail: string;
}

export interface FeedStatusInput {
  freshness: Freshness | null;
  vehicleCount: number;
  hasSnapshot: boolean;
  online: boolean;
  error: string | null;
}

function offlineBanner(input: FeedStatusInput): FeedBanner {
  const detail = input.online
    ? "The vehicle feed is unreachable. Showing the last known positions."
    : "You are offline. Showing the last known positions when available.";
  return {
    id: "offline",
    tone: "danger",
    title: input.online ? "Feed offline" : "You are offline",
    detail,
  };
}

function staleBanner(freshness: Freshness): FeedBanner {
  const age = freshness.updatedText || "unknown";
  return {
    id: "stale",
    tone: "warn",
    title: "Feed is stale",
    detail: `Last update ${age}. Positions may be out of date.`,
  };
}

/** Derives ordered banners for offline, error, stale and empty feed states. */
export function deriveFeedBanners(input: FeedStatusInput): FeedBanner[] {
  const banners: FeedBanner[] = [];
  const offline = !input.online || input.freshness?.state === "offline";
  if (offline) banners.push(offlineBanner(input));
  if (input.error) {
    banners.push({
      id: "error",
      tone: "warn",
      title: "Some data failed to load",
      detail: input.error,
    });
  }
  if (!offline && input.freshness?.state === "stale") {
    banners.push(staleBanner(input.freshness));
  }
  if (input.hasSnapshot && input.vehicleCount === 0) {
    banners.push({
      id: "empty",
      tone: "info",
      title: "No buses reported",
      detail: "No live vehicles are in the current feed. Try again shortly.",
    });
  }
  return banners;
}
