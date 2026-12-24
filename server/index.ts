import 'dotenv/config';
import express from "express";
import cors from "cors";
import { registerRoutes } from "./routes";
import { registerStaticV2Routes } from "./static-api";
import { startStaticSubsystem } from "./static/startup";
import { serveStatic } from "./static";
import { createServer } from "http";
import { installRequestGuards, installErrorHandler, log } from "./http-guard";

export { log };

const app = express();
const httpServer = createServer(app);

// Enable CORS for Vercel frontend
app.use(cors({
  origin: [
    "https://cota-tracker.vercel.app",
    "http://localhost:3000",
    "http://localhost:5000"
  ],
  methods: ["GET", "POST", "OPTIONS"],
  credentials: false
}));

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

installRequestGuards(app);

(async () => {
  await registerRoutes(httpServer, app);
  registerStaticV2Routes(app);
  startStaticSubsystem();
  installErrorHandler(app);

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    try {
      serveStatic(app);
    } catch (err) {
      console.warn("[Static] Failed to serve static files:", (err as Error).message);
    }
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
