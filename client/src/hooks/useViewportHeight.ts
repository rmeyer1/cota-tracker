import { useEffect, useState } from "react";

function readHeight(): number {
  if (typeof window === "undefined") return 0;
  return window.innerHeight || document.documentElement.clientHeight || 0;
}

export function useViewportHeight(): number {
  const [height, setHeight] = useState(() => readHeight());

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setHeight(readHeight());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return height;
}
