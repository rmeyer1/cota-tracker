import type { Express, NextFunction, Request, Response } from "express";
import {
  classifyDbError,
  dbUnavailableBody,
  isDbUnavailableError,
  responseTimeoutMs,
} from "./db";

const RETRY_AFTER_HEADER = "Retry-After";
const REQUEST_TIMEOUT_CODE = "REQUEST_TIMEOUT";
const REQUEST_TIMEOUT_MESSAGE = "Request timed out";

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}

/** Logs method, path, status and duration only — never response bodies. */
export function requestLogger() {
  return (req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on("finish", () => {
      if (!req.path.startsWith("/api")) return;
      log(`${req.method} ${req.path} ${res.statusCode} in ${Date.now() - start}ms`);
    });
    next();
  };
}

/**
 * Hard upper bound for API responses. If a handler is still pending when the
 * deadline fires, answer with a structured 503; late handler writes are dropped.
 */
export function apiResponseTimeout(timeoutMs: number = responseTimeoutMs()) {
  return (_req: Request, res: Response, next: NextFunction) => {
    let timedOut = false;
    const originalJson = res.json.bind(res);
    const originalStatus = res.status.bind(res);
    res.json = ((body: unknown) => {
      if (timedOut || res.headersSent || res.writableEnded) return res;
      return originalJson(body);
    }) as Response["json"];

    const timer = setTimeout(() => {
      if (timedOut || res.headersSent || res.writableEnded) return;
      timedOut = true;
      res.setHeader(RETRY_AFTER_HEADER, "5");
      originalStatus(503);
      originalJson({ error: REQUEST_TIMEOUT_MESSAGE, code: REQUEST_TIMEOUT_CODE });
    }, timeoutMs);
    timer.unref?.();

    const clear = () => clearTimeout(timer);
    res.on("finish", clear);
    res.on("close", clear);
    next();
  };
}

/** Maps DB failures to structured 503 JSON; other errors keep the v1 shape. */
export function apiErrorHandler() {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      if (!res.writableEnded) res.end();
      return;
    }
    const mapped = classifyDbError(err);
    if (isDbUnavailableError(mapped)) {
      console.error(`[API] Database unavailable (${mapped.code}): ${mapped.message}`);
      res.setHeader(RETRY_AFTER_HEADER, mapped.retryAfterSeconds);
      return res.status(503).json(dbUnavailableBody(mapped));
    }
    const status =
      (err as { status?: number; statusCode?: number })?.status ??
      (err as { statusCode?: number })?.statusCode ??
      500;
    const message = (err as { message?: string })?.message || "Internal Server Error";
    console.error("Internal Server Error:", status, message);
    return res.status(status).json({ message });
  };
}

/** Installs response-timeout + request logging; must run before routes. */
export function installRequestGuards(app: Express, timeoutMs: number = responseTimeoutMs()): void {
  app.use("/api", apiResponseTimeout(timeoutMs));
  app.use(requestLogger());
}

/** Installs the API error handler; must run after routes are registered. */
export function installErrorHandler(app: Express): void {
  app.use(apiErrorHandler());
}
