#!/usr/bin/env node
// Module-boundary guardrail backed by dependency-cruiser (rules in .dependency-cruiser.cjs).
import { spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "node_modules", "dependency-cruiser", "bin", "dependency-cruiser.mjs");
const CONFIG = path.join(ROOT, ".dependency-cruiser.cjs");
const TARGETS = ["client/src", "shared", "server"];

export function runBoundaries(root = ROOT, targets = TARGETS, config = CONFIG) {
  const result = spawnSync(process.execPath, [BIN, "--config", config, ...targets], {
    cwd: root,
    encoding: "utf8",
  });
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

export function parseSummary(output) {
  const match = output.match(/(\d+) dependency violations \((\d+) errors?, (\d+) warnings?\)/);
  if (!match) return { total: 0, errors: 0, warnings: 0 };
  return { total: Number(match[1]), errors: Number(match[2]), warnings: Number(match[3]) };
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isCli) {
  const { status, stdout, stderr } = runBoundaries();
  if (stdout.trim()) console.log(stdout.trim());
  if (stderr.trim()) console.error(stderr.trim());
  const summary = parseSummary(stdout);
  console.log(`Import boundaries: ${summary.errors} error(s), ${summary.warnings} warning(s).`);
  process.exit(status === 0 ? 0 : 1);
}
