import { afterEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { parseSummary, runBoundaries } from "../../script/check-boundaries.mjs";

const tmpDirs: string[] = [];

function makeProject(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "boundary-check-"));
  tmpDirs.push(root);
  for (const dir of ["shared", "server"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  fs.writeFileSync(
    path.join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./client/src/*"] } } })
  );
  return root;
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("import boundary guardrail", () => {
  it("fails on a planted domain -> ui import", () => {
    const root = makeProject({
      "client/src/domain/vehicle.ts": 'import { Card } from "@/ui/card";\nexport const v = Card;\n',
      "client/src/ui/card.ts": "export const Card = 1;\n",
    });
    const { status, stdout } = runBoundaries(root);
    const summary = parseSummary(stdout);
    expect(status).toBe(1);
    expect(summary.errors).toBeGreaterThanOrEqual(1);
    expect(stdout).toContain("domain-pure");
    expect(stdout).toContain("client/src/domain/vehicle.ts");
  });

  it("passes when layers only import allowed layers", () => {
    const root = makeProject({
      "client/src/domain/vehicle.ts": 'import { config } from "@/config/site";\nexport const v = config;\n',
      "client/src/config/site.ts": "export const config = 1;\n",
      "client/src/ui/card.ts": 'import { v } from "@/domain/vehicle";\nexport const Card = v;\n',
    });
    const { status, stdout } = runBoundaries(root);
    expect(status).toBe(0);
    expect(parseSummary(stdout).errors).toBe(0);
  });
});
