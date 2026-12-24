import { storage } from "../storage";
import { getCachedTripUpdates, getCachedVehicles } from "../cache/liveState";

// Haversine distance in km (used only for vehicle-to-stop distance in ETA calculation)
export function haversine(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface StopEtaRow {
  vehicleId: string;
  routeId: string;
  tripId: string;
  label: string;
  distanceToStop: number;
  etaMinutes: number;
  delay: number;
  bearing: number;
  vehicleLat: number;
  vehicleLon: number;
  distUserToStop: number;
}

export async function buildStopEtas(
  stopId: string,
  userLat: number,
  userLon: number,
): Promise<{ etas: StopEtaRow[]; stop: NonNullable<Awaited<ReturnType<typeof storage.getStop>>> } | null> {
  const stop = await storage.getStop(stopId);
  if (!stop) return null;

  const vehicles = getCachedVehicles();
  const tripUpdates = getCachedTripUpdates();
  const distUserToStop = haversine(userLat, userLon, stop.stopLat, stop.stopLon);
  const etas = vehicles
    .map((v) => {
      const tripUpdate = tripUpdates.find((tu) => tu.tripId === v.tripId);
      const stopUpdate = tripUpdate?.stopTimeUpdates.find((su) => su.stopId === stopId);
      const distToStop = haversine(v.latitude, v.longitude, stop.stopLat, stop.stopLon);
      const etaMinutes = Math.round((distToStop / 25) * 60);
      const delay = stopUpdate?.arrivalDelay || 0;
      return {
        vehicleId: v.vehicleId,
        routeId: v.routeId,
        tripId: v.tripId,
        label: v.label,
        distanceToStop: Math.round(distToStop * 1000),
        etaMinutes: etaMinutes + Math.round(delay / 60),
        delay,
        bearing: v.bearing,
        vehicleLat: v.latitude,
        vehicleLon: v.longitude,
        distUserToStop: Math.round(distUserToStop * 1000),
      };
    })
    .filter((e) => e.distanceToStop < 15000 && e.etaMinutes < 60)
    .sort((a, b) => a.etaMinutes - b.etaMinutes)
    .slice(0, 10);

  return { etas, stop };
}

export interface NearbyStopResult {
  stop: {
    stopId: string;
    stopName: string;
    lat: number;
    lon: number;
    distanceMeters: number;
    walkMinutes: number;
  };
  vehicles: {
    vehicleId: string;
    routeId: string;
    routeName: string;
    routeColor: string;
    etaMinutes: number;
    distanceMeters: number;
    bearing: number;
  }[];
}

async function routeLookup(): Promise<Map<string, { routeShortName: string; routeColor: string }>> {
  const vehicles = getCachedVehicles();
  const routeMap = new Map<string, { routeShortName: string; routeColor: string }>();
  const uniqueRouteIds = [...new Set(vehicles.map((v) => v.routeId))];
  await Promise.all(
    uniqueRouteIds.map(async (routeId) => {
      const route = await storage.getRoute(routeId);
      if (route) {
        routeMap.set(routeId, {
          routeShortName: route.routeShortName,
          routeColor: route.routeColor || "1976D2",
        });
      }
    }),
  );
  return routeMap;
}

function nearbyVehiclesForStop(
  stop: { stopId: string; stopName: string; stopLat: number; stopLon: number; distance: number },
  routeMap: Map<string, { routeShortName: string; routeColor: string }>,
): NearbyStopResult {
  const vehicles = getCachedVehicles();
  const nearbyVehicles = vehicles
    .map((v) => {
      const dist = haversine(v.latitude, v.longitude, stop.stopLat, stop.stopLon);
      const route = routeMap.get(v.routeId);
      return {
        vehicleId: v.vehicleId,
        routeId: v.routeId,
        routeName: route?.routeShortName || v.routeId,
        routeColor: route?.routeColor || "1976D2",
        etaMinutes: Math.round((dist / 25) * 60),
        distanceMeters: Math.round(dist * 1000),
        bearing: v.bearing,
      };
    })
    .filter((v) => v.distanceMeters < 10000 && v.etaMinutes < 45)
    .sort((a, b) => a.etaMinutes - b.etaMinutes)
    .slice(0, 5);

  return {
    stop: {
      stopId: stop.stopId,
      stopName: stop.stopName,
      lat: stop.stopLat,
      lon: stop.stopLon,
      distanceMeters: Math.round(stop.distance),
      walkMinutes: Math.round((stop.distance / 1000 / 5) * 60),
    },
    vehicles: nearbyVehicles,
  };
}

export async function buildNearbyEtas(
  userLat: number,
  userLon: number,
): Promise<NearbyStopResult[]> {
  const nearbyStops = (await storage.getStopsNearby(userLat, userLon, 0.8)).slice(0, 5);
  const routeMap = await routeLookup();
  return Promise.all(nearbyStops.map((stop) => nearbyVehiclesForStop(stop, routeMap)));
}
