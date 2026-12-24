import { useEffect, useState } from "react";

export interface SafeAreaInsets {
  top: number;
  bottom: number;
}

const ZERO: SafeAreaInsets = { top: 0, bottom: 0 };

function measureInsets(): SafeAreaInsets {
  if (typeof document === "undefined") return ZERO;
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;" +
    "padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);";
  document.body.appendChild(probe);
  const styles = getComputedStyle(probe);
  const top = parseFloat(styles.paddingTop) || 0;
  const bottom = parseFloat(styles.paddingBottom) || 0;
  probe.remove();
  return { top, bottom };
}

/** Reads resolved safe-area env() values so JS detent math matches CSS layout. */
export function useSafeAreaInsets(): SafeAreaInsets {
  const [insets, setInsets] = useState<SafeAreaInsets>(ZERO);

  useEffect(() => {
    const refresh = () => setInsets(measureInsets());
    refresh();
    window.addEventListener("resize", refresh);
    window.addEventListener("orientationchange", refresh);
    return () => {
      window.removeEventListener("resize", refresh);
      window.removeEventListener("orientationchange", refresh);
    };
  }, []);

  return insets;
}
