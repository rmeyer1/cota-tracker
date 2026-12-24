/** Formats epoch seconds as a local HH:MM clock time; empty string when absent. */
export function formatClockTime(epochSeconds: number | null | undefined): string {
  if (epochSeconds === null || epochSeconds === undefined || !Number.isFinite(epochSeconds)) {
    return "";
  }
  return new Date(epochSeconds * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Relative arrival label for an epoch-seconds timestamp against a wall-clock ms instant. */
export function formatEtaMinutes(
  arrivalSeconds: number | null | undefined,
  nowMs: number
): string {
  if (arrivalSeconds === null || arrivalSeconds === undefined || !Number.isFinite(arrivalSeconds)) {
    return "";
  }
  const diffMinutes = Math.ceil((arrivalSeconds * 1000 - nowMs) / 60000);
  if (diffMinutes <= 0) return "Now";
  return `${diffMinutes} min`;
}
