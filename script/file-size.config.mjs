// File-size guardrail configuration.
// Counts are non-blank, non-comment lines. Existing oversized hand-written files
// are allowlisted with the issue that owns their refactor. Files already over
// the 300-line hard cap are frozen at their current count, so any growth still
// fails. Files under the cap are listed for ownership tracking only. Do not add
// new entries or raise a ceiling: shrink or split the file instead.
export default {
  hardCap: 300,
  warnThreshold: 200,
  allowlist: {
    // 457 raw lines / 379 counted. Owning issue: BE-5 #45 (split GTFS-RT proto and decoders).
    "server/gtfs-realtime.ts": { maxLines: 379, issue: "#45" },
    // 349 raw lines / 272 counted. Owning issue: BE-5 #45 (split routes into delivery modules).
    "server/routes.ts": { maxLines: 272, issue: "#45" },
    // 310 raw lines / 213 counted. Owning issue: BE-5 #45 (server modularization).
    "server/redis-cache.ts": { maxLines: 213, issue: "#45" },
    // 432 raw lines / 354 counted. Owning issues: FE-3 #34 (Leaflet -> MapLibre), FE-8 #39 (GPU layer).
    "client/src/components/BusMap.tsx": { maxLines: 354, issue: "#34, #39" },
  },
};
