interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="var(--hud-accent)" />
        <path
          d="M8 22V14a8 8 0 0116 0v8"
          stroke="var(--hud-accent-ink)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="12" cy="22" r="2.5" fill="var(--hud-accent-ink)" />
        <circle cx="20" cy="22" r="2.5" fill="var(--hud-accent-ink)" />
        <rect
          x="10"
          y="11"
          width="12"
          height="5"
          rx="1.5"
          fill="var(--hud-accent-ink)"
          opacity="0.4"
        />
      </svg>
      {!compact && (
        <div className="min-w-0">
          <h1 className="hud-text-13 font-bold leading-none">COTA Tracker</h1>
          <p className="hud-text-10 hud-muted leading-tight">Columbus · Live transit</p>
        </div>
      )}
    </div>
  );
}
