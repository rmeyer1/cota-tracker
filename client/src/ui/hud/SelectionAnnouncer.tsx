interface SelectionAnnouncerProps {
  message: string;
}

/** Polite live region so map selections (WebGL) are announced to screen readers. */
export function SelectionAnnouncer({ message }: SelectionAnnouncerProps) {
  return (
    <div
      className="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="selection-announcer"
    >
      {message}
    </div>
  );
}
