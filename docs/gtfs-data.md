# Committed `gtfs-data/` (static GTFS bloat note)

The repository commits a snapshot of the COTA static GTFS feed under `gtfs-data/`:

| File | Size | Why it is here |
| --- | --- | --- |
| `stop_times.txt` | 19 MB | Parsed into the in-memory static bundle for served stop ids per trip |
| `shapes.txt` | 3.7 MB | Indexed into in-memory v2 shape bundles and v1 route shapes |
| `trips.txt`, `routes.txt`, `stops.txt`, `calendar.txt`, ... | small | Indexed into the in-memory v2 trip/route/stop bundles |
| `cota.gtfs.zip` | 3.7 MB | Local copy of the upstream zip extracted by the loader |
| `google.log` | 301 KB | Shipped inside the upstream COTA zip; not used by the app |

## Why it is still committed (BE-4 decision)

BE-4 did not remove `gtfs-data/` because the app has a **local-first** startup path:

- `server/static/bootstrap.ts` builds the in-memory static bundle from `gtfs-data/`
  and serves every v1/v2 static endpoint from it without a database or network access.
- `server/gtfs-loader.ts` downloads/extracts the upstream zip into `GTFS_DATA_DIR`
  when the local feed is missing or stale (refreshed via the probe marker on the
  data dir, `.gtfs-upstream.json` — no Postgres `gtfs_meta` table).
- The committed files make local runs, tests (`tests/server/static/committed-gtfs.test.ts`),
  and containers without COTA network access reproducible.

Deleting them in this PR would break local-first boot and the committed-data smoke test
without a replacement source.

## Removal plan

1. Host the static feed in object storage or a released artifact (e.g. a GitHub release
   asset or a Render disk / S3 bucket) and download it into `GTFS_DATA_DIR` on startup.
2. Keep a tiny trimmed fixture (a few shapes/trips) under `tests/fixtures/gtfs/` for unit
   and smoke tests, instead of `stop_times.txt`, `shapes.txt` and `cota.gtfs.zip`.
3. Remove `gtfs-data/` from git (and add it to `.gitignore`) once startup can fetch the
   feed or the disk is provisioned; Git LFS is the fallback if offline local runs must
   remain the default.
4. Drop `google.log` from any future committed snapshot; it is a COTA artifact, not GTFS.

The runtime already honors `GTFS_DATA_DIR` (see `.env.example` and `render.yaml`), so the
loader and bundle code do not need changes when the data moves out of git. There is no
database import path: the Postgres dependency was retired in #83 and the Render Postgres
instance can be decommissioned.
