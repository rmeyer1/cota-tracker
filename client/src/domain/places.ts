export interface PlaceDefinition {
  id: string;
  name: string;
  category: string;
  aliases: readonly string[];
  lat: number;
  lon: number;
}

/** Curated Columbus-area destinations used by instant place search. */
export const PLACES: readonly PlaceDefinition[] = [
  {
    id: "airport",
    name: "John Glenn Columbus International Airport",
    category: "Airport",
    aliases: ["airport", "cmh", "john glenn", "airconnect"],
    lat: 39.998,
    lon: -82.8918,
  },
  {
    id: "easton",
    name: "Easton Town Center",
    category: "Shopping",
    aliases: ["easton", "easton town center", "shopping"],
    lat: 40.0509,
    lon: -82.9158,
  },
  {
    id: "polaris",
    name: "Polaris Fashion Place",
    category: "Shopping",
    aliases: ["polaris", "polaris mall", "fashion place"],
    lat: 40.1447,
    lon: -82.9841,
  },
  {
    id: "downtown",
    name: "Downtown Columbus",
    category: "District",
    aliases: ["downtown", "capitol", "statehouse", "high street"],
    lat: 39.9612,
    lon: -82.9988,
  },
  {
    id: "osu",
    name: "Ohio State University",
    category: "Campus",
    aliases: ["osu", "ohio state", "university", "campus"],
    lat: 39.9995,
    lon: -83.0157,
  },
  {
    id: "terminal",
    name: "COTA Transit Terminal",
    category: "Transit",
    aliases: ["terminal", "transit terminal", "cota", "downtown terminal"],
    lat: 39.9594,
    lon: -83.0034,
  },
  {
    id: "zoo",
    name: "Columbus Zoo and Aquarium",
    category: "Attraction",
    aliases: ["zoo", "aquarium"],
    lat: 40.1541,
    lon: -83.116,
  },
  {
    id: "arena",
    name: "Nationwide Arena",
    category: "Arena",
    aliases: ["arena", "nationwide", "nationwide arena"],
    lat: 39.969,
    lon: -83.0061,
  },
  {
    id: "museum",
    name: "Columbus Museum of Art",
    category: "Museum",
    aliases: ["museum", "art museum", "cma"],
    lat: 39.9645,
    lon: -82.9885,
  },
  {
    id: "fairground",
    name: "Ohio Expo Center & State Fair",
    category: "Fairgrounds",
    aliases: ["fairground", "fairgrounds", "expo", "state fair"],
    lat: 40.0043,
    lon: -82.991,
  },
  {
    id: "park",
    name: "Franklin Park Conservatory",
    category: "Park",
    aliases: ["park", "conservatory", "franklin park"],
    lat: 39.9641,
    lon: -82.9517,
  },
  {
    id: "hospital",
    name: "Riverside Methodist Hospital",
    category: "Hospital",
    aliases: ["hospital", "medical", "riverside"],
    lat: 40.032,
    lon: -83.032,
  },
  {
    id: "convention",
    name: "Greater Columbus Convention Center",
    category: "Convention",
    aliases: ["convention", "convention center", "ccc"],
    lat: 39.9725,
    lon: -83.002,
  },
  {
    id: "mall",
    name: "The Mall at Tuttle Crossing",
    category: "Shopping",
    aliases: ["mall", "tuttle", "tuttle crossing"],
    lat: 40.0968,
    lon: -83.114,
  },
];
