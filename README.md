# COTA Tracker

Live COTA (Central Ohio Transit Authority) bus tracker for Columbus, Ohio. A
MapLibre GL JS map shows live vehicle positions, route shapes, stops and ETAs
from COTA's public GTFS and GTFS-Realtime feeds, served by an Express API with
an optional Postgres/PostGIS store and Redis cache.

## Quick start (local-first)

1. Install dependencies: `npm ci`.
2. Optional: copy `.env.example` to `.env` and fill in placeholders (see
   [Environment variables](#environment-variables)). Startup is local-first:
   with no `DATABASE_URL` the server still boots, serves `/api/status` (503
   while the DB is unavailable), fetches live GTFS-RT feeds and serves the v2
   static bundles from the committed `gtfs-data/` directory.
3. Start the app. `npm run dev` runs `NODE_ENV=development tsx server/index.ts`
   and serves the Vite middleware plus the API on `http://localhost:5000`
   (`PORT` overrides the port). FE-1 repaired this script; it starts and serves
   the client and `/api/status` without a prior build. You can also run the
   production bundle with `npm run build && npm start`.
4. The v1 static reads (`/api/routes`, `/api/routes/:routeId`, `/api/stops`,
   `/api/stops/nearby`, `/api/eta`) are served from the same in-memory GTFS
   bundle as v2 and answer a structured 503 while the bundle is still loading;
   they never read Postgres. For the legacy Postgres import path, create a
   database with the PostGIS extension, set `DATABASE_URL`, then apply
   `migrations/0000_init_postgis.sql` and `migrations/0001_gtfs_meta.sql`
   (or `npm run db:push`). The server imports the static GTFS feed into
   Postgres on first startup and skips the re-import while the stored
   `staticVersion` matches.
5. Verify: `npm run verify` (see [Guardrails](#modular-code-guardrails)).

Expected startup log lines include `[Redis] REDIS_URL not set, running without
Redis cache`, `[WS] WebSocket server initialized on /ws/vehicles` and
`[Static] Serving static version <version>`; missing `DATABASE_URL` logs
`[Init] Failed to initialize GTFS: DbUnavailableError: DATABASE_URL is not configured`
and polling still starts. On boot the static subsystem also probes the upstream
GTFS zip and refreshes local files when the feed is expired or the probe changed,
logging `[Static] Downloading upstream GTFS feed` and
`[Static] Loaded static version <version>` before re-importing Postgres.

## Environment variables

`.env.example` lists every placeholder; never commit real secrets or keys.

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required for DB-backed endpoints | server | Postgres connection string (Supabase/PostGIS). Missing or unreachable DB makes DB-backed endpoints answer fast structured 503s instead of crashing. A `sslmode` is added automatically when absent. |
| `REDIS_URL` | Optional | server | Redis cache/pub-sub. When unset or disconnected the server runs without Redis and `/api/status` reports `redis.configured: false`. |
| `OHGO_API_KEY` | Optional | server | Ohio DOT OHGO traffic API key (read server-side from the process env; set on Render, never in the client bundle). Without it traffic polling is disabled. |
| `VITE_CARTO_API_KEY` | Optional | client (Vercel build) | CARTO basemap key for the MapLibre Positron/Dark Matter styles. Read only by `client/src/config/mapStyles.ts`, appended as `?key=` to the style URL, and inlined into the client bundle at build time. Without it the map falls back to unauthenticated CARTO styles. Restrict the key to localhost and the Vercel production/preview domains. See `docs/basemaps.md`. |
| `CARTO_API_KEY` | Not used today | server | The stale issue card mentions it, but current wiring is client-side only (`VITE_CARTO_API_KEY` per FE-3). If it is ever moved server-side it must come from the server env, not the client. |
| `VITE_API_URL` | Optional | client (Vercel) | Base URL of the Render API when the frontend is hosted separately (e.g. `https://cota-tracker-api.onrender.com`). Used for REST/static/WS endpoints (`http->ws`, `https->wss`); falls back to relative same-origin paths when unset. |
| `VITE_WS_URL` | Optional | client (Vercel) | Explicit WebSocket base URL override (e.g. `wss://cota-tracker-api.onrender.com`). When unset, the vehicle WS derives from `VITE_API_URL`, then same origin. |
| `GTFS_DATA_DIR` | Optional | server | Directory holding static GTFS files; defaults to `./gtfs-data`. Render mounts a disk at `/data` and sets this. |
| `GTFS_REFRESH_INTERVAL_MS` | Optional | server | Upstream GTFS zip ETag/Last-Modified probe interval in ms (min 60000, default 6h). |
| `PORT` | Optional | server | Listen port; defaults to `5000`. Render sets `10000`. |
| `PG_CONNECT_TIMEOUT_MS`, `PG_QUERY_TIMEOUT_MS`, `PG_POOL_MAX`, `DB_RESPONSE_TIMEOUT_MS` | Optional | server | DB hardening knobs (defaults 1000ms connect, 1500ms query, pool 10, 1800ms API response timeout). |

Both `CARTO_API_KEY` and `VITE_CARTO_API_KEY` are documented in the issue card;
only `VITE_CARTO_API_KEY` is wired in the current client code. Keys are
placeholders only in this repository.

## Observability: `/api/status`

`GET /api/status` is a fast diagnostics endpoint with `Cache-Control: no-store`.
It answers `200` when Postgres is healthy and `503` with `Retry-After: 5` when
the DB is unavailable (BE-1 fast-503 behavior preserved). DB and Redis health
are probed separately and in parallel with hard timeouts (Postgres check 1700ms,
Redis ping 1000ms), so a down database or stalled Redis never hangs status.

Fields:

- `status`: `ok` or `degraded`.
- `db`: `{ ok, latencyMs?, postgis?, code?, error? }`; `latencyMs` is the Postgres round-trip time for the health probe.
- `redis`: `{ ok, configured, latency?, error? }`; `latency` is the Redis `PING` time in ms when connected.
- `latency`: `{ db, redis }` convenience copy of the two probe latencies, `null` when that check is not ok.
- `feeds.vehicles` / `feeds.tripUpdates`: `{ feedTime, feedAgeMs, feedAgeSeconds, staleAfterMs, fresh }`.
  `feedTime` is the upstream GTFS-RT header timestamp in epoch seconds, and feed
  age is measured from that upstream feed time (never receipt time); `fresh` is
  `false` once the age exceeds `staleAfterMs` (90s).
- `feedTime`, `feedAgeMs`, `feedAgeSeconds`, `feedFresh`: top-level copies of the vehicle feed diagnostics.
- `lastRealtimeUpdate`: the vehicle feed time in ms (legacy field retained).
- `ws`: `{ available, clientCount, v2Available, v2ClientCount, totalClientCount }` for `/ws/vehicles` and `/ws/v2/vehicles`.
- `static`: `{ loaded, staticVersion, tripCount, shapeCount, routeCount, routesCatalogCount, stopCount, feedStartDate, feedEndDate, feedExpired, shapeResolution, parity }` for the served static bundles. `routesCatalogCount` is the number of routes in the bundle's routes catalog (what `/api/routes` serves) and `stopCount` is the full stops index size (what `/api/stops` serves). `shapeResolution` is `{ staticVersion, trips, shapes, routes, vehicles, withTripId, tripMatched, shapeResolved, resolutionRate, unresolvedTripIds }`; `resolutionRate` is `shapeResolved / withTripId` rounded to 3 decimals (`null` when no vehicle has a trip id) and `unresolvedTripIds` lists up to 5 sample ids, so a stale or mismatched static feed is visible as a low rate instead of silent `shapeId: null`s. `parity` is `{ ok, catalogRoutes, tripRoutes, vehicleRoutes, missingFromCatalog }`: it compares route ids referenced by v2 trips and live vehicles against the routes catalog so a route missing from the catalog (e.g. `030` in #78) surfaces as `ok: false` with the missing ids listed.
- `gtfsLoaded` mirrors `static.loaded` (the in-memory static bundle is loaded, independent of Postgres), plus `vehicleCount`, `alertCount`, `weatherEnabled`, `trafficEnabled`, `trafficIncidentCount`, `uptime`.

Example response with no `DATABASE_URL` and no `REDIS_URL` (measured locally with
`npm run dev`; status returned 503 in 31ms, subsequent calls in 3ms with an
unreachable Postgres/Redis configured):

```json
{
  "gtfsLoaded": false,
  "vehicleCount": 190,
  "alertCount": 30,
  "lastRealtimeUpdate": 1798113349000,
  "feedTime": 1798113349,
  "feedAgeMs": 29539,
  "feedAgeSeconds": 29,
  "feedFresh": true,
  "feeds": {
    "vehicles": { "feedTime": 1798113349, "feedAgeMs": 29539, "feedAgeSeconds": 29, "staleAfterMs": 90000, "fresh": true },
    "tripUpdates": { "feedTime": 1798113349, "feedAgeMs": 29539, "feedAgeSeconds": 29, "staleAfterMs": 90000, "fresh": true }
  },
  "weatherEnabled": true,
  "trafficEnabled": false,
  "trafficIncidentCount": 0,
  "uptime": 7.97,
  "status": "degraded",
  "db": { "ok": false, "latencyMs": 1, "code": "DB_NOT_CONFIGURED", "error": "Database unavailable" },
  "redis": { "ok": false, "configured": false, "error": "REDIS_URL not configured" },
  "latency": { "db": null, "redis": null },
  "ws": { "available": true, "clientCount": 0, "v2Available": true, "v2ClientCount": 0, "totalClientCount": 0 }
}
```

## API and v2 contract

All endpoints are GET. Legacy v1 shapes are kept intact; v2 is additive and
validated by Zod schemas in `shared/contract/`.

### Legacy v1

- `GET /api/vehicles`, `GET /api/vehicles/:routeId`
- `GET /api/trip-updates?routeId=&tripId=`, `GET /api/trip-updates/:tripId`
- `GET /api/alerts`, `GET /api/weather`, `GET /api/traffic`, `GET /api/ws-status`
- `GET /api/routes`, `GET /api/routes/:routeId`, `GET /api/stops`, `GET /api/stops/nearby?lat=&lon=&radius=`, `GET /api/stops/:stopId` (served from the in-memory GTFS bundle; 503 `{ error, code: "STATIC_NOT_LOADED" }` with `Retry-After: 5` until the bundle loads)
- `GET /api/eta?lat=&lon=&stopId=` (resolves stops, nearby stops and route names/colors from the same bundle)
- `GET /api/stops/nearby` scans the in-memory stops index with haversine (`radius` in km, default `0.5`), returns `distance` in meters sorted ascending, `LIMIT 20`.
- `GET /api/status` (above)
- WebSocket `/ws/vehicles`: sends `{ type: "vehicle_update", timestamp, vehicles, vehicleCount }` on connect (current snapshot) or `{ type: "heartbeat", timestamp }`; broadcasts on each new upstream `feedTime`.

### v2 (contract version 2, `shared/contract`)

- `GET /api/v2/vehicles` → `VehiclesSnapshotV2`: `{ v: 2, feedTime, serverTime, staticVersion, vehicles: VehicleFixV2[] }`.
- `GET /api/v2/trip-updates?routeId=&tripId=` → `TripUpdatesFeedV2`: `{ v: 2, feedTime, serverTime, staticVersion, tripUpdates }`; route-filtered responses are capped (20 trips × 12 stop updates) to keep payloads bounded.
- `GET /api/v2/eta?stopId=` → `EtaResponseV2`: `{ v: 2, feedTime, serverTime, staticVersion, stopId, etas }` (max 10, only from vehicles whose trip update lists that stop).
- `GET /api/v2/static/shapes`, `/api/v2/static/trips`, `/api/v2/static/stops` → immutable static bundles (`ShapeBundleV2`, `TripBundleV2`, `StopBundleV2`) built from GTFS `shapes.txt`/`trips.txt`/`stops.txt`+`stop_times.txt`. Append `?version=<staticVersion>` for the immutable variant; without it the current version is returned with revalidate semantics. Unknown versions return 404 and missing bundles return 503.
- WebSocket `/ws/v2/vehicles`: each frame is `{ type: "snapshot", data: VehiclesSnapshotV2 }` or `{ type: "heartbeat", serverTime }`; sends a snapshot on connect and broadcasts when `feedTime` advances.
- Missing values are honest `null`s (speed/bearing/shape association/etc.); no invented data. `feedTime` is upstream header seconds; `serverTime` is server ms.
- **Payload budget (#69, refs #31 #45):** at ~175 vehicles, `GET /api/v2/vehicles`
  is budgeted at **≤ 6 KB gzipped and ≤ 36 KB raw**. This replaces the early
  ≤ 60%-of-v1 ratio target. Live baseline measured on master@839d3c2
  (6 paired polls, 172–174 buses, 2026-12-24): v1 45.3 KB raw / 7.9 KB gzip-6;
  v2 34.7 KB raw (76.5% of v1) / 5.7 KB gzip-6 (71.4%). The ratio gap comes
  from the added `shapeId`/`directionId` fields and honest `null`s, costs about
  1 KB gzipped per 30 s snapshot, and parsing 35 KB of JSON takes under 1 ms, so
  a v2.1/v3 contract change (compact encodings plus decoder and fallbacks) is not
  justified; larger uncompressed WebSocket wire cost is tracked separately in #70.

`shared/contract` exposes `CONTRACT_VERSION = 2`, `STATIC_BUNDLE_VERSION = 2` and
the schemas/types for vehicles, trip updates, ETAs, shapes, stops and trips.
Tests under `tests/contract/` validate the schemas.

### Caching and compression (BE-5)

Snapshots (`/api/vehicles`, trip updates, v2 realtime) return an `ETag` and
`Cache-Control: public, max-age=0, s-maxage=15, stale-while-revalidate=30`, and
answer matching `If-None-Match` with a bodyless 304. Versioned static bundles use
`public, max-age=31536000, immutable`; unversioned static requests use
`public, max-age=0, must-revalidate`. Responses above 1 KB are gzip/deflate
compressed. Route-filtered trip updates and traffic payloads are trimmed.
`/api/status` is `no-store` and must remain fast.

## Deployment

### Vercel (frontend)

`vercel.json` builds the client with `npm run build` and publishes
`dist/public`, rewriting all paths to `index.html`. Set `VITE_API_URL` to the
Render API origin (e.g. `https://cota-tracker-api.onrender.com`; optionally
`VITE_WS_URL`) and `VITE_CARTO_API_KEY` in the Vercel project environment (all
environments).
Restrict the CARTO key to the Vercel production and preview domains (and
localhost for local builds) in the CARTO account; remember the key is embedded
in the client bundle. The Vite build root is `client/`.

### Render (API, planned production host)

`render.yaml` defines the `cota-tracker-api` web service (Ohio region, starter
plan, disk mounted at `/data` with `GTFS_DATA_DIR=/data`, `PORT=10000`) and a
`cota-tracker-redis` instance. Set `DATABASE_URL`, optional `REDIS_URL` and
`OHGO_API_KEY` in the Render dashboard (`sync: false`). Deploy with
`render blueprint create` or by connecting the repo. The service was
intentionally disabled during the audit and is re-enabled after local testing;
no deploy is performed by this PR.

**Known caveat:** `render.yaml` uses `healthCheckPath: /api/status`, and
`/api/status` intentionally returns 503 when Postgres is down (BE-1 fast-503
semantics preserved). A Render restart/pause policy will therefore treat a DB
outage as an unhealthy service and may restart the instance. This is
documented rather than silently changing health semantics; if Render restarts
become undesirable, point `healthCheckPath` at a liveness-only endpoint or
relax the policy.

### E2E browser tests

Playwright (Chromium) drives the built client against a local fixture server
with no API keys or external network access. Specs live in `e2e/specs/` and run
on two projects: `desktop` (1280×800) and `mobile` (iPhone 13 viewport, touch).

```bash
npx playwright install --with-deps chromium   # once per machine
npm run test:e2e                              # VITE_E2E=1 vite build + playwright test
npm run test:e2e:ui                           # interactive UI mode
npx playwright test --project=desktop         # a single project
npx playwright show-report                    # HTML report after a run
```

How it stays deterministic:

- `e2e/support/server.mjs` serves `dist/public` with SPA fallback and fakes
  `/api/*` and `/ws/vehicles` from the committed `client/src/fixtures/` data
  (`e2e/support/mock-api.mjs`, `fixtures.mjs`). Start it manually with
  `node e2e/support/server.mjs` (port `E2E_PORT`, default `4173`).
- `e2e/support/test.ts` intercepts every browser request: local hosts pass
  through, CARTO style requests are answered with the empty `e2e/support/style.json`,
  and all other external requests are aborted.
- Fixture-mode specs use `/?source=fixture&loop=1&speed=200` (recorded snapshots
  played at 200× so vehicles move during the test). Live-mode specs use `/` and
  the mock `/api/v2/vehicles` endpoint.
- `VITE_E2E=1` exposes the MapLibre instance on `window.__cotaE2E` for e2e
  helpers (`e2e/support/map.ts`); production builds never set it.
- On failure Playwright writes trace, screenshot and error context under
  `test-results/` plus an HTML report in `playwright-report/` (`trace: "retain-on-failure"`,
  `screenshot: "only-on-failure"`).

### CI

`.github/workflows/verify.yml` (copy kept at `artifacts/verify-workflow.yml`)
runs two jobs on PRs and pushes to `master`: `verify` (`npm ci` +
`npm run verify`) and `e2e` (caches Playwright browsers, installs Chromium with
`--with-deps`, runs `npm run test:e2e`, and uploads `test-results/` and
`playwright-report/` when the job fails). Both jobs must pass; because Render
and Vercel auto-deploy `master`, the PR checks are the deployment gate. The
original job token lacked workflow scope, so `.github/workflows/verify.yml`
could not be pushed; apply `artifacts/verify-workflow.yml` once a
workflow-scoped token is available.

## Modular code guardrails

- Hard cap **300** non-blank, non-comment lines per source file; refactor
  trigger at **200** lines (warnings); functions **≤ 50** lines; React
  components **≤ 150** lines; cyclomatic complexity **≤ 10**.
- Import boundaries (`npm run check:boundaries`, `.dependency-cruiser.cjs`):
  the client is split into `config/` (leaf), `domain/` (pure; zero DOM, map,
  network or UI imports), `transport/`, `map/` and `ui/` layers with the rules
  enforced by dependency-cruiser; `server/delivery/` may reach `server/ingest/`
  only through `server/cache/`; circular dependencies are reported as warnings.
- No inline HTML/SVG marker string templates in map components.
- Do not add entries to or raise ceilings in `script/file-size.config.mjs`
  (currently empty allowlist); split files instead.
- `npm run verify` runs `typecheck` + `lint` + `test` (Vitest) + `check:size` +
  `check:boundaries`. `npm run build` builds the client bundle and the
  `dist/index.cjs` server bundle via `script/build.ts`.

## Known gaps / waived items

- **v2 snapshot payload budget (#69, refs #31 #45):** the v1-relative ≤ 60%
  target was retired in favor of an absolute budget of **≤ 6 KB gzipped and
  ≤ 36 KB raw** at ~175 vehicles. Live baseline on master@839d3c2 (6 paired
  polls, 172–174 buses, 2026-12-24): v1 45.3 KB raw / 7.9 KB gzip-6; v2 34.7 KB
  raw (76.5% of v1) / 5.7 KB gzip-6 (71.4%). No contract change is planned (no
  v2.1/v3): the added `shapeId`/`directionId`/honest `null`s account for the
  ratio gap, ~1 KB gzipped per 30 s snapshot is negligible, parsing 35 KB of JSON
  takes under 1 ms, and compact encodings would cost a contract change plus a
  decoder and fallbacks. Larger uncompressed WebSocket payloads are tracked in
  #70. Responses are unchanged by this docs revision.
- **Render `healthCheckPath: /api/status` returns 503 when DB is down**, which
  can cause restart loops during a Postgres outage; documented above.
- Live Postgres/PostGIS, Redis and Render deployment checks were not run in
  this container (no secrets/database available); unit/integration tests cover
  the down-DB/down-Redis paths and a real `/api/status` response with both
  absent.
- The committed `gtfs-data/` static feed (including the 19 MB `stop_times.txt`
  and `google.log`) is intentionally retained for local-first boot; see
  `docs/gtfs-data.md` for the removal plan.
- The committed `gtfs-data/` snapshot is the **January 2026** COTA feed
  (`2026-JAN-05-BB_20251230`, service ended 2026-05-03), while the live GTFS-RT
  feed uses current trip ids. The boot freshness check and refresh loop replace
  it from the upstream zip (currently `2026-SEP-07-BB_20260924`); until the
  upstream probe/download succeeds, trip→shape resolution stays `0` and
  `static.feedExpired` / `static.shapeResolution` in `/api/status` report why.
