export interface FileSizeConfig {
  hardCap: number;
  warnThreshold: number;
  allowlist: Record<string, { maxLines: number; issue: string }>;
}
export function countLines(content: string): number;
export function collectFiles(root: string): string[];
export function evaluateProject(
  root: string,
  config?: FileSizeConfig
): { errors: string[]; warnings: string[]; results: { rel: string; lines: number; status: string }[] };
declare const defaultConfig: FileSizeConfig;
export default defaultConfig;
