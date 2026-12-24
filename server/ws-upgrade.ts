import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";

export type UpgradeHandler = (req: IncomingMessage, socket: Duplex, head: Buffer) => void;

/** Returns the request pathname without query string. */
export function requestPathname(req: IncomingMessage): string {
  const url = req.url ?? "";
  const query = url.indexOf("?");
  return query >= 0 ? url.slice(0, query) : url;
}

/**
 * Attaches a path-scoped WebSocket upgrade listener. Other listeners on the
 * same HTTP server (v1 and v2 sockets, Vite HMR) keep receiving their own paths.
 */
export function attachUpgradeHandler(
  server: Server,
  pathname: string,
  handler: UpgradeHandler,
): () => void {
  const listener = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (requestPathname(req) !== pathname) return;
    handler(req, socket, head);
  };
  server.on("upgrade", listener);
  return () => server.off("upgrade", listener);
}
