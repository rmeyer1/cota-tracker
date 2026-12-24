import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

const listeners = new Set<(theme: Theme) => void>();

function initialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

let currentTheme: Theme = initialTheme();

function applyTheme(theme: Theme): void {
  currentTheme = theme;
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }
  for (const listener of [...listeners]) listener(theme);
}

/** Shared theme store so the map and HUD popover observe the same value. */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(currentTheme);

  useEffect(() => {
    applyTheme(currentTheme);
    listeners.add(setThemeState);
    return () => {
      listeners.delete(setThemeState);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(currentTheme === "dark" ? "light" : "dark");
  }, []);

  return { theme, toggleTheme };
}
