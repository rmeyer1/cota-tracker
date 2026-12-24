export interface HudRoute {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
}

export interface HudAlert {
  id: string;
  headerText: string;
  descriptionText: string;
  effect: string;
  routeIds: string[];
}

export interface HudWeather {
  current: {
    temperature: number;
    temperatureUnit: string;
    shortForecast: string;
    precipChance: number;
    isDaytime: boolean;
  } | null;
  alerts: {
    id: string;
    event: string;
    severity: string;
    headline: string;
  }[];
}

export interface HudNearbyVehicle {
  vehicleId: string;
  routeId: string;
  routeName: string;
  routeColor: string;
  etaMinutes: number;
  distanceMeters: number;
}

export interface HudNearbyStop {
  stop: {
    stopId: string;
    stopName: string;
    distanceMeters: number;
    walkMinutes: number;
  };
  vehicles: HudNearbyVehicle[];
}

export type HudTheme = "light" | "dark";
