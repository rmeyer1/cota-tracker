import type { Express } from "express";
import type { Server } from "http";
import { getVehicleSnapshot } from "./gtfs-realtime";
import { startWeatherPolling } from "./weather";
import { startTrafficPolling } from "./traffic";
import { initRedis, subscribeToVehicleUpdates } from "./redis-cache";
import {
  initWebSocket,
  setVehicleSnapshotSource,
} from "./websocket";
import { registerStatusRoute } from "./status";
import { registerRealtimeRoutes, registerAuxiliaryRoutes } from "./delivery/realtimeRoutes";
import { registerStaticRoutes } from "./delivery/staticRoutes";
import { registerEtaRoutes } from "./delivery/etaRoutes";
import { initializeGtfs } from "./delivery/startup";

export async function registerRoutes(server: Server, app: Express) {
  await initRedis();

  subscribeToVehicleUpdates((data) => {
    console.log(`[Redis] Received pub/sub update, timestamp: ${data.timestamp}`);
  });

  initWebSocket(server);
  setVehicleSnapshotSource(getVehicleSnapshot);

  await initializeGtfs();
  startWeatherPolling();
  startTrafficPolling();

  registerRealtimeRoutes(app);
  registerStaticRoutes(app);
  registerEtaRoutes(app);
  registerAuxiliaryRoutes(app);
  registerStatusRoute(app);
}
