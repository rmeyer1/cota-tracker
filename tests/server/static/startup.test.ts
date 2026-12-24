import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { startStaticSubsystem } from "../../../server/static/startup";
import { createStaticBundleStore } from "../../../server/static/store";

const originalDir = process.env.GTFS_DATA_DIR;
const tmpDirs: string[] = [];

async function makeGtfsDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "static-startup-"));
  tmpDirs.push(dir);
  await fs.writeFile(path.join(dir, "feed_info.txt"), "feed_publisher_name,feed_version\nCOTA,2026-JAN\n");
  await fs.writeFile(
    path.join(dir, "shapes.txt"),
    "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns1,40.0,-83.0,1\ns1,40.001,-83.0,2\n",
  );
  await fs.writeFile(
    path.join(dir, "trips.txt"),
    "route_id,service_id,trip_id,direction_id,shape_id\n001,S,T1,0,s1\n",
  );
  await fs.writeFile(path.join(dir, "routes.txt"), "route_id,route_short_name\n001,1\n");
  return dir;
}

afterEach(async () => {
  if (originalDir === undefined) delete process.env.GTFS_DATA_DIR;
  else process.env.GTFS_DATA_DIR = originalDir;
  for (const dir of tmpDirs.splice(0)) await fs.rm(dir, { recursive: true, force: true });
});

describe("startStaticSubsystem", () => {
  it("publishes local bundles via bootstrap when the loop is disabled", async () => {
    process.env.GTFS_DATA_DIR = await makeGtfsDir();
    const store = createStaticBundleStore();
    const subsystem = startStaticSubsystem({
      store,
      startLoop: false,
      freshness: false,
      waitForInit: async () => undefined,
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(store.current()?.staticVersion).toBe("2026-JAN");
    expect(subsystem.refresher).toBeDefined();
    subsystem.stop();
  });
});
