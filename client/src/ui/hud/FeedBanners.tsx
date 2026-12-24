import { AlertTriangle, Info, WifiOff } from "lucide-react";
import type { FeedBanner, FeedBannerTone } from "@/domain/feedStatus";

interface FeedBannersProps {
  banners: FeedBanner[];
}

function toneClass(tone: FeedBannerTone): string {
  if (tone === "danger") return "hud-danger";
  if (tone === "warn") return "hud-warn";
  return "hud-accent";
}

function BannerIcon({ id, tone }: { id: FeedBanner["id"]; tone: FeedBannerTone }) {
  const className = `h-3.5 w-3.5 shrink-0 mt-0.5 ${toneClass(tone)}`;
  if (id === "offline") return <WifiOff className={className} aria-hidden="true" />;
  if (id === "error" || id === "stale") return <AlertTriangle className={className} aria-hidden="true" />;
  return <Info className={className} aria-hidden="true" />;
}

/** Non-blocking status banners for error, empty, stale and offline feed states. */
export function FeedBanners({ banners }: FeedBannersProps) {
  if (banners.length === 0) return null;
  return (
    <div
      className="flex flex-col gap-1.5 pointer-events-auto"
      role="status"
      aria-live="polite"
      data-testid="feed-banners"
    >
      {banners.map((banner) => (
        <div
          key={banner.id}
          className="flex items-start gap-2 rounded-[var(--r-sm)] px-2.5 py-2 hud-glass-strong"
          data-testid={`feed-banner-${banner.id}`}
          data-tone={banner.tone}
        >
          <BannerIcon id={banner.id} tone={banner.tone} />
          <div className="min-w-0">
            <p className={`hud-text-11 font-semibold ${toneClass(banner.tone)}`}>
              {banner.title}
            </p>
            <p className="hud-text-10 hud-muted leading-snug">{banner.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
