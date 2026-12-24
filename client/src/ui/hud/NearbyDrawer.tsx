import { X, LocateFixed } from "lucide-react";
import { NearbyContent } from "./NearbyContent";

interface NearbyDrawerProps {
  open: boolean;
  location: { latitude: number; longitude: number } | null;
  onClose: () => void;
}

/** Desktop "Near me" floating drawer above the pill bar. */
export function NearbyDrawer({ open, location, onClose }: NearbyDrawerProps) {
  if (!open) return null;

  return (
    <section
      className="hidden md:block fixed z-[1050] left-1/2 -translate-x-1/2 w-[min(380px,calc(100vw-24px))] p-3 hud-glass-strong hud-popover"
      style={{
        bottom:
          "calc(var(--space-5) + var(--hud-pill-h) + var(--safe-bottom))",
      }}
      role="dialog"
      aria-label="Nearby arrivals"
      data-testid="nearby-drawer"
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <LocateFixed className="h-3.5 w-3.5 hud-accent" aria-hidden="true" />
          <h2 className="hud-text-13 font-semibold">Near me</h2>
        </div>
        <button
          type="button"
          className="hud-icon-btn !h-6 !min-w-6"
          onClick={onClose}
          aria-label="Close nearby arrivals"
          data-testid="nearby-close"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[min(50dvh,420px)] overflow-y-auto hud-scroll pr-1">
        <NearbyContent location={location} />
      </div>
    </section>
  );
}
