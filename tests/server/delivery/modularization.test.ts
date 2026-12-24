import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getFeedMessageType } from "../../../server/gtfs-realtime-proto";

const root = path.resolve(import.meta.dirname, "..", "..", "..");
const serverDir = path.join(root, "server");

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (entry.name.endsWith(".ts")) files.push(full);
  }
  return files;
}

describe("server modularization", () => {
  it("keeps the GTFS-RT proto definition in its own module", () => {
    const protoModule = path.join(serverDir, "gtfs-realtime-proto.ts");
    expect(fs.existsSync(protoModule)).toBe(true);
    const protoSource = fs.readFileSync(protoModule, "utf8");
    expect(protoSource).toContain('syntax = "proto2"');
    expect(getFeedMessageType().name).toBe("FeedMessage");

    const others = sourceFiles(serverDir).filter((file) => file !== protoModule);
    for (const file of others) {
      const source = fs.readFileSync(file, "utf8");
      expect(source, path.relative(root, file)).not.toContain('syntax = "proto2"');
    }
  });

  it("gives each feed its own decoder module", () => {
    for (const feed of ["vehicle", "trip", "alerts"]) {
      const file = path.join(serverDir, "decoders", `${feed}.ts`);
      expect(fs.existsSync(file), feed).toBe(true);
    }
  });

  it("keeps delivery modules off ingest except through cache", () => {
    const deliveryFiles = sourceFiles(path.join(serverDir, "delivery"));
    expect(deliveryFiles.length).toBeGreaterThan(0);
    for (const file of deliveryFiles) {
      const source = fs.readFileSync(file, "utf8");
      expect(source, path.basename(file)).not.toMatch(/from\s+["'][^"']*\/ingest\//);
    }
  });
});
