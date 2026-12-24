import { afterEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { countLines, evaluateProject } from "../../script/check-file-size.mjs";

const tmpDirs: string[] = [];

function makeProject(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "size-check-"));
  tmpDirs.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return root;
}

function codeLines(count: number): string {
  return Array.from({ length: count }, (_, i) => `export const line${i} = ${i};`).join("\n");
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("countLines", () => {
  it("ignores blank lines, line comments and block comments", () => {
    const src = ["// note", "", "/* block", " * still comment", " */", "export const a = 1; // trailing"]
      .join("\n");
    expect(countLines(src)).toBe(1);
  });
});

describe("file-size guardrail", () => {
  it("passes a 300-line file and fails a planted 301-line file", () => {
    const okRoot = makeProject({ "client/src/domain/ok.ts": codeLines(300) });
    expect(evaluateProject(okRoot).errors).toEqual([]);

    const badRoot = makeProject({ "client/src/domain/planted.ts": codeLines(301) });
    const result = evaluateProject(badRoot);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("client/src/domain/planted.ts: 301");
    expect(result.errors[0]).toContain("hard cap 300");
  });

  it("warns above 200 lines without failing", () => {
    const root = makeProject({ "client/src/domain/warn.ts": codeLines(250) });
    const result = evaluateProject(root);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("warn > 200");
  });

  it("fails an allowlisted file that grows past its recorded ceiling", () => {
    const root = makeProject({ "server/legacy.ts": codeLines(40) });
    const config = {
      hardCap: 300,
      warnThreshold: 200,
      allowlist: { "server/legacy.ts": { maxLines: 39, issue: "#45" } },
    };
    const result = evaluateProject(root, config);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain("exceeds allowlisted ceiling 39");
    expect(result.errors[0]).toContain("#45");
  });
});
