export function runBoundaries(
  root?: string,
  targets?: string[],
  config?: string
): { status: number; stdout: string; stderr: string };
export function parseSummary(output: string): { total: number; errors: number; warnings: number };
