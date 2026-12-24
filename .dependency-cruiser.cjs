/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-pure",
      comment: "domain/ has zero DOM, map, network or UI imports.",
      severity: "error",
      from: { path: "^client/src/domain/" },
      to: { pathNot: "^(client/src/domain/|client/src/config/|shared/)" },
    },
    {
      name: "transport-no-map-or-ui",
      comment: "transport/ never imports map/ or ui/.",
      severity: "error",
      from: { path: "^client/src/transport/" },
      to: { path: "^client/src/(map|ui)/" },
    },
    {
      name: "map-no-ui-or-transport",
      comment: "map/ may import domain/ and config/ but not ui/ or transport/.",
      severity: "error",
      from: { path: "^client/src/map/" },
      to: { path: "^client/src/(ui|transport)/" },
    },
    {
      name: "ui-no-map-or-transport",
      comment: "ui/ never imports map/ internals or transport/.",
      severity: "error",
      from: { path: "^client/src/ui/" },
      to: { path: "^client/src/(map|transport)/" },
    },
    {
      name: "config-leaf",
      comment: "config/ is leaf configuration and may not import higher layers.",
      severity: "error",
      from: { path: "^client/src/config/" },
      to: { path: "^client/src/(app|transport|map|ui)/" },
    },
    {
      name: "delivery-ingest-via-cache",
      comment: "server/delivery/ reaches server/ingest/ only through server/cache/.",
      severity: "error",
      from: { path: "^server/delivery/" },
      to: { path: "^server/ingest/" },
    },
    {
      name: "no-circular",
      // Existing server/gtfs-realtime.ts <-> server/redis-cache.ts cycle is owned by BE-5 (#45).
      comment: "Circular dependencies break module boundaries.",
      severity: "warn",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"],
    },
  },
};
