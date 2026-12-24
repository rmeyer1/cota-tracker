import fs from "fs";
import path from "path";

const FIXTURE_DIR = path.resolve(import.meta.dirname, "..", "..", "client", "src", "fixtures");

export function readFixture<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8")) as T;
}

export const fixtureStyle = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, "style.json"), "utf8")
);
