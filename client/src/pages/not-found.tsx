import { AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div
      className="flex min-h-dvh w-full items-center justify-center"
      style={{ background: "var(--hud-map-bg)" }}
    >
      <div className="w-full max-w-md mx-4 p-6 hud-glass">
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="h-5 w-5 hud-danger" aria-hidden="true" />
          <h1 className="hud-text-17">404 · Page not found</h1>
        </div>
        <p className="hud-text-13 hud-muted">
          Did you forget to add the page to the router?
        </p>
      </div>
    </div>
  );
}
