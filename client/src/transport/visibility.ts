export interface VisibilityMonitor {
  isHidden(): boolean;
  subscribe(listener: (hidden: boolean) => void): () => void;
}

/** Browser `document` visibility adapter; null when no DOM is available. */
export function getDocumentVisibility(): VisibilityMonitor | null {
  if (
    typeof document === "undefined" ||
    typeof document.addEventListener !== "function"
  ) {
    return null;
  }
  return {
    isHidden: () =>
      document.visibilityState === "hidden" || document.hidden === true,
    subscribe(listener) {
      const handler = () =>
        listener(
          document.visibilityState === "hidden" || document.hidden === true
        );
      document.addEventListener("visibilitychange", handler);
      return () => document.removeEventListener("visibilitychange", handler);
    },
  };
}
