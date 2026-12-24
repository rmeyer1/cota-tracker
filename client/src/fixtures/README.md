# Fixtures

- `vehicles-snapshots.v2.json` — 21 sequential `VehiclesSnapshotV2` payloads recorded from COTA's public GTFS-RT VehiclePositions feed (`https://gtfs-rt.cota.vontascloud.com/TMGTFSRealTimeWebService/Vehicle/VehiclePositions.pb`) on 2026-12-24 04:27:02–04:36:27 UTC (~28 s capture cadence, 30 s feed cadence). Snapshot index 8 is an exact upstream repeat of index 7 (`feedTime` 1798086620, identical vehicles) and is preserved for dedupe tests. `serverTime` is the capture receive time in ms; per-vehicle `timestamp` values are staggered as delivered by COTA. Missing `speed`/`bearing` are `null`; `status` is omitted when absent from the protobuf feed.
- `shapes.v2.json` — `ShapeBundleV2` generated from COTA static GTFS (`feed_version` `2026-SEP-07-BB_20260924`) downloaded on the same date. `cumM` uses `shape_dist_traveled` converted from km to m when monotonic, otherwise haversine distance.
- `trips.v2.json` — `TripMapV2` generated from the same static GTFS `trips.txt`, joining every recorded `tripId` to `routeId`, `shapeId`, `directionId`, and `headsign`.

These are real recorded sequences normalized to the v2 contract; BE-3 (#43) can replace them with exported `/api/v2/vehicles` fixtures once that endpoint lands.
