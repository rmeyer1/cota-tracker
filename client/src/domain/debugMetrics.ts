export interface MotionMetricsState {
  fixesProcessed: number;
  snaps: number;
  gpsFixes: number;
  lurchCount: number;
  fadeOverCount: number;
  tripChangeCount: number;
  deadStopCount: number;
  standingSamples: number;
  coastingSamples: number;
}

export interface MotionDebugMetrics extends MotionMetricsState {
  snapRate: number;
}

export function createMotionMetrics(): MotionMetricsState {
  return {
    fixesProcessed: 0,
    snaps: 0,
    gpsFixes: 0,
    lurchCount: 0,
    fadeOverCount: 0,
    tripChangeCount: 0,
    deadStopCount: 0,
    standingSamples: 0,
    coastingSamples: 0,
  };
}

export function recordFixMetric(metrics: MotionMetricsState, snapped: boolean): void {
  metrics.fixesProcessed += 1;
  if (snapped) metrics.snaps += 1;
  else metrics.gpsFixes += 1;
}

export function snapshotMetrics(metrics: MotionMetricsState): MotionDebugMetrics {
  const attempted = metrics.snaps + metrics.gpsFixes;
  return {
    ...metrics,
    snapRate: attempted > 0 ? metrics.snaps / attempted : 0,
  };
}

export function resetMetrics(metrics: MotionMetricsState): void {
  Object.assign(metrics, createMotionMetrics());
}
