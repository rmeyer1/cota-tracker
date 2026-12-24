import type { ServerOptions } from "ws";

/**
 * Conservative permessage-deflate shared by the v1 and v2 vehicle sockets.
 * Disabling context takeover bounds per-connection memory for many mobile
 * clients, and frames below 1 KiB (heartbeats) skip deflate. Clients that do
 * not offer the extension keep connecting with uncompressed frames.
 */
export const WS_SERVER_OPTIONS: ServerOptions = {
  noServer: true,
  perMessageDeflate: {
    threshold: 1024,
    serverNoContextTakeover: true,
    clientNoContextTakeover: true,
    zlibDeflateOptions: { level: 6, memLevel: 7 },
  },
};
