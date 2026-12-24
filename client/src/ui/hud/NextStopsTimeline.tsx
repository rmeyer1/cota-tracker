import type { NextStopRow } from "@/domain/stopEta";
import { formatClockTime, formatEtaMinutes } from "@/lib/time";

interface NextStopsTimelineProps {
  rows: NextStopRow[];
  nowMs: number;
  testId?: string;
}

/** Vertical NEXT STOPS timeline built from real TripUpdates predictions. */
export function NextStopsTimeline({ rows, nowMs, testId }: NextStopsTimelineProps) {
  if (rows.length === 0) {
    return (
      <p className="hud-text-11 hud-muted py-1" data-testid={testId ? `${testId}-empty` : undefined}>
        No predicted stops yet.
      </p>
    );
  }
  return (
    <ol className="relative space-y-1.5" data-testid={testId}>
      {rows.map((row, index) => (
        <NextStopItem
          key={`${row.stopId}-${row.stopSequence ?? index}`}
          row={row}
          nowMs={nowMs}
          last={index === rows.length - 1}
        />
      ))}
    </ol>
  );
}

function NextStopItem({
  row,
  nowMs,
  last,
}: {
  row: NextStopRow;
  nowMs: number;
  last: boolean;
}) {
  return (
    <li className="flex items-start gap-2" data-testid={`next-stop-${row.stopId}`}>
      <span className="relative flex h-3 w-3 shrink-0 items-center justify-center mt-0.5">
        <span
          className="h-2 w-2 rounded-full"
          style={{ background: "var(--hud-accent)" }}
          aria-hidden="true"
        />
        {!last && (
          <span
            className="absolute top-3 h-[calc(100%+2px)] w-px"
            style={{ background: "var(--hud-hair-strong)" }}
            aria-hidden="true"
          />
        )}
      </span>
      <div className="min-w-0 flex-1 flex items-baseline justify-between gap-2">
        <span className="hud-text-12 truncate">{row.stopName}</span>
        <span className="shrink-0 inline-flex items-baseline gap-1 hud-tnum">
          <span className="hud-text-11 font-semibold">{formatEtaMinutes(row.arrivalTime, nowMs)}</span>
          <span className="hud-text-10 hud-muted">{formatClockTime(row.arrivalTime)}</span>
          {row.status === "scheduled" && (
            <span className="hud-chip" data-testid={`next-stop-scheduled-${row.stopId}`}>
              Sched
            </span>
          )}
        </span>
      </div>
    </li>
  );
}
