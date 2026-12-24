# Basemaps (CARTO + MapLibre GL JS)

The tracker renders live vehicles and routes with MapLibre GL JS over CARTO's muted
vector basemaps:

| App theme | CARTO style | URL |
| --- | --- | --- |
| light | Positron | `https://basemaps.cartocdn.com/gl/positron-gl-style/style.json` |
| dark | Dark Matter | `https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json` |

Both style URLs live in `client/src/config/mapStyles.ts`. When a key is configured the
module appends `?api_key=<key>` to the style URL, and CARTO rewrites the style's tile,
glyph and sprite URLs to carry the key. Without a key the map falls back to the
unauthenticated style URLs so local development still runs (CARTO may show its
watermark until a key is supplied).

## Key wiring

- The client reads the key only from Vite env config: `VITE_CARTO_API_KEY`.
- Set it locally in an uncommitted `.env.local` (see `.env.example` for the placeholder)
  and in the Vercel project environment for development/preview/production builds.
- Never commit the key or hardcode it in source; the key is inlined into the client
  bundle at build time because browser requests hit CARTO directly.

## Domain restriction

Any key shipped to the browser is visible to users. Restrict the CARTO key in the CARTO
account to the app's domains where supported:

- `http://localhost:5000` / `http://localhost:5173` for local development
- the Vercel production domain
- the Vercel preview deployment domains (e.g. `*.vercel.app` for the project)

If domain restriction cannot cover a deployment target, move style resolution behind a
server endpoint that injects the key (the style module is the single place to change).
