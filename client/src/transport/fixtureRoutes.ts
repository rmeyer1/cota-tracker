import rawRoutes from "@/fixtures/routes.v2.json";

export interface FixtureRoute {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeColor: string | null;
  routeTextColor: string | null;
  routeType: number;
}

/** Offline route list mirroring COTA static GTFS routes.txt. */
export const fixtureRouteList: FixtureRoute[] = (rawRoutes as { routes: FixtureRoute[] }).routes;
