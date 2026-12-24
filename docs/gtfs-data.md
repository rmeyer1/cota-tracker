# Committed `gtfs-data/` (static GTFS bloat note)

The repository commits a snapshot of the COTA static GTFS feed under `gtfs-data/`:

| File | Size | Why it is here |
| --- | --- | --- |
| `stop_times.txt` | 19 MB | Imported into Postgres by `server/gtfs-loader.ts` / `server/gtfs-db-import.ts` |
| `shapes.txt` | 3.7 MB | Shape geometry imported into Postgres and indexed into v2 shape bundles |
| `trips.txt`, `routes.txt`, `stops.txt`, `calendar.txt`, ... | small | Imported into Postgres and used for the v2 trip/route indexes |
| `cota.gtfs.zip` | 3.7 MB | Local copy of the upstream zip extracted by the loader |
| `google.log` | 301 KB | Shipped inside the upstream COTA zip; not used by the app |

## Why it is still committed (BE-4 decision)

BE-4 did not remove `gtfs-data/` because the app has a **local-first** startup path:

- `server/static/bootstrap.ts` serves `/api/v2/static/shapes` and `/api/v2/static/trips`
  directly from `gtfs-data/` without needing Postgres or network access.
- `server/gtfs-loader.ts` loads the DB from the same directory when Postgres is empty or
  when the feed's `staticVersion` changes.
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
loader and bundle code do not need changes when the data moves out of git.
