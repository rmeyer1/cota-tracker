#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import defaultConfig from "./file-size.config.mjs";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".html"]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage", "gtfs-data", "migrations", ".github"]);
const JSX_COMMENT_RE = /^\{\s*\/\*.*\*\/\s*\}$/;

function openBlock(text) {
  if (text.startsWith("<!--") && !text.includes("-->")) return "-->";
  if (text.startsWith("/*") && !text.includes("*/")) return "*/";
  const open = text.indexOf("/*");
  if (open >= 0 && !text.includes("*/", open + 2)) return "*/";
  return null;
}

function stripLeading(text, blockEnd) {
  if (!blockEnd) return { text, blockEnd: openBlock(text) };
  const end = text.indexOf(blockEnd);
  if (end < 0) return { text: "", blockEnd };
  const rest = text.slice(end + blockEnd.length).trim();
  return { text: rest, blockEnd: openBlock(rest) };
}

function isCommentLine(line) {
  return (
    line.startsWith("//") ||
    line.startsWith("/*") ||
    line.startsWith("<!--") ||
    JSX_COMMENT_RE.test(line)
  );
}

export function countLines(content) {
  const kept = [];
  let blockEnd = null;
  for (const raw of content.split(/\r?\n/)) {
    const step = stripLeading(raw.trim(), blockEnd);
    blockEnd = step.blockEnd;
    if (step.text && !isCommentLine(step.text)) kept.push(step.text);
  }
  return kept.length;
}

export function collectFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (SOURCE_EXTENSIONS.has(path.extname(entry.name)) && !entry.name.endsWith(".d.ts")) {
        files.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  };
  walk(root);
  return files.sort();
}

export function evaluateProject(root, config = defaultConfig) {
  const hardCap = config.hardCap ?? 300;
  const warnThreshold = config.warnThreshold ?? 200;
  const allowlist = config.allowlist ?? {};
  const errors = [];
  const warnings = [];
  const results = [];
  for (const rel of collectFiles(root)) {
    const lines = countLines(fs.readFileSync(path.join(root, rel), "utf8"));
    const allowed = allowlist[rel];
    if (allowed) {
      if (lines > allowed.maxLines) {
        errors.push(`${rel}: ${lines} lines exceeds allowlisted ceiling ${allowed.maxLines} (${allowed.issue})`);
      } else {
        results.push({ rel, lines, status: "allowlisted" });
      }
    } else if (lines > hardCap) {
      errors.push(`${rel}: ${lines} non-blank, non-comment lines (hard cap ${hardCap})`);
    } else if (lines > warnThreshold) {
      warnings.push(`${rel}: ${lines} lines (warn > ${warnThreshold}, hard cap ${hardCap})`);
    }
  }
  return { errors, warnings, results };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  const { errors, warnings, results } = evaluateProject(process.cwd());
  for (const r of results) console.log(`  allowed  ${r.lines.toString().padStart(4)}  ${r.rel}`);
  for (const w of warnings) console.warn(`  WARN     ${w}`);
  for (const e of errors) console.error(`  FAIL     ${e}`);
  console.log(`File-size guardrail: ${results.length} allowlisted, ${warnings.length} warning(s), ${errors.length} error(s).`);
  process.exit(errors.length ? 1 : 0);
}
