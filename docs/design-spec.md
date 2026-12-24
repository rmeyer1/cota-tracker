# COTA Tracker design spec

Status: approved design direction for the COTA Tracker redesign (reference: [subwaze.io](https://subwaze.io)).
Owner: Apollo · Product Design. Live app: <https://cota-tracker.vercel.app> (API <https://cota-tracker.onrender.com>).

This document is the permanent design reference for the tracker UI: the Subwaze principles we adopted, the token system, layout, screens, states, the vehicle motion model, component boundaries, and accessibility guardrails. It describes the intended design. Where the implementation differs, the difference is tracked in issues, not by editing this spec silently.

Related docs: [`docs/basemaps.md`](basemaps.md) (CARTO + MapLibre basemap and key wiring), [`docs/gtfs-data.md`](gtfs-data.md).

---

## 1. Design principles (from the Subwaze reference)

Subwaze feels tasteful, lightweight and modern because of restraint, not decoration:

1. **The map is the interface.** Chrome is a few floating glass surfaces over a full-bleed map: a left panel and a bottom control bar on desktop; a top bar and a bottom sheet on mobile. No full-width header, no alert strip.
2. **Quiet map, loud transit.** The basemap is muted and desaturated. Route color is reserved for route badges, route lines and vehicles; UI chrome stays neutral.
3. **One typeface, tight scale, tabular numbers.** A single self-hosted variable sans, a small type scale, and tabular numerals on every time, distance and count.
4. **Glass, hairlines, small radii.** Translucent panels with background blur, 0.5–1 px hairline borders, 12 px panel radius.
5. **Small marks, not big pins.** Vehicles are compact marks that show heading; labels are small pills. Nothing piles into unreadable stacks downtown.
6. **Smoothness comes from the client model.** Each feed update is treated as a re-plan, never as a jump. Position is a continuous function of time evaluated every frame along the route shape. Transport can be plain polling or WebSocket; the feel comes from interpolation.
7. **Honest data.** Freshness reflects feed and vehicle timestamps, and copy says when positions are estimated or stale.

Do not copy Subwaze's custom 3D engine. Copy the layering: map underneath, labels and HUD as lightweight DOM overlays, vehicles drawn by the map renderer rather than as DOM pins.

### 1.1 What makes Subwaze feel silky vs a typical 15–30 s tracker

| Typical tracker | Subwaze |
|---|---|
| Marker jumps or tweens to each new fix, then waits | Position is a continuous function of time evaluated every frame |
| Straight line between fixes | Follows route geometry (distance along shape) |
| Fixed tween duration unrelated to feed cadence | Duration = that vehicle's own fix interval |
| Ease-out to a stop after each update | Linear motion; keeps moving (half rate) if the update is late |
| Ignores fix age | Uses per-fix age; predicts forward |
| Teleports on bad fixes | Blends re-plans; fades implausible jumps |
| Heading snaps or is absent | Tangent-smoothed heading |
| Stops ignored | Dwell model slows and holds at stops |

Subwaze reference measurements (desktop 1440×900, mobile 390×844): left panel 288 px wide at 12 px inset; bottom control bar 40 px tall, centered; mobile top bar 44 px at 8 px inset; mobile sheet top radius 14 px, grabber 36×4 px, detents peek 148 px / half 52 dvh / full `100dvh − 64px − safe-top`.

---

## 2. Design tokens

Implemented in `client/src/ui/tokens/` (`color.css`, `type.css`, `space.css`, `elevation.css`, `motion.css`, `glass.css`, `components.css`).

### 2.1 Color

| Token | Dark (default) | Light | Spec intent |
|---|---|---|---|
| Glass panel `--hud-glass` | `#101216b8` (`rgba(16,18,22,.72)`) | `#ffffffc7` | `rgba(16,18,22,.72)` + `blur(20px) saturate(1.5)` |
| Strong glass `--hud-glass-strong` | `#101216e6` | `#ffffffe6` | near-opaque glass for banners and popovers |
| Solid fallback `--hud-solid` | `#15181e` | `#f7f8fa` | reduced transparency / no backdrop-filter |
| Ink `--hud-ink` | `#eceef1` | `#16181c` | primary text |
| Muted ink `--hud-ink-muted` | `#a6adb9` | `#525a66` | secondary text (opaque, contrast-safe) |
| Faint ink `--hud-ink-faint` | `#8d95a3` | `#5e6775` | placeholders, tertiary text |
| Hairline `--hud-hair` / strong | `#ffffff1f` / `#ffffff38` | `#16181c21` / `#16181c38` | `rgba(255,255,255,.12)` |
| Accent / focus | `#7cb0ff` / `#9ecbff` | `#1d4ed8` / `#1d4ed8` | focus ring 2 px, offset 2 px |
| OK / warn / danger | `#5ee29a` / `#f5c26b` / `#ff8a8a` | `#166534` / `#92400e` / `#b91c1c` | live, stale, error |
| Map background `--hud-map-bg` | `#0d1015` | `#eef0f3` | fallback behind basemap |
| Route fallback | `#2563eb` | `#2563eb` | when GTFS route color is missing |

Glass recipe: `background: var(--hud-glass); backdrop-filter: blur(20px) saturate(1.5); border: 0.5px solid var(--hud-hair); border-radius: 12px; box-shadow: var(--hud-shadow-2)`. Under `prefers-reduced-transparency: reduce`, or when `backdrop-filter` is unsupported, panels fall back to `--hud-solid` with no blur.

Dark is the default theme; light follows the user's Appearance choice (Layers → Appearance).

### 2.2 Typography

- One family, self-hosted: `"Inter Variable"` (`@fontsource-variable/inter`), fallbacks Inter, system-ui. No third-party font CDNs.
- Scale: 10.5 / 11 / 12 / 12.5 / 13 / 15 / 17 px (`--text-10` … `--text-17`). Weights 400 / 500 / 600 / 700.
- Tabular numerals (`.hud-tnum`: `font-variant-numeric: tabular-nums`) on times, distances, counts, countdowns and fix ages.
- Section labels: 10.5 px / 600, uppercase, letter-spacing `.04em`, muted ink.

### 2.3 Space, radius, elevation

- Spacing: 4, 8, 12, 16, 20, 24 px (`--space-1` … `--space-6`). Touch minimum `--touch-min: 44px`.
- Radii: panel `--r: 12px`, controls `--r-sm: 8px`, route badge `--r-badge: 6px`, pills `--r-pill: 999px`.
- Hairline width `--hair-w: 0.5px`.
- Elevation (dark): `--hud-shadow-1 0 2px 10px rgba(0,0,0,.36)`; `--hud-shadow-2 0 14px 40px rgba(0,0,0,.48), 0 2px 8px rgba(0,0,0,.32)`; `--hud-shadow-3 0 24px 64px rgba(0,0,0,.60), 0 6px 16px rgba(0,0,0,.40)`.

### 2.4 Layout dimensions

| Token | Value |
|---|---|
| `--hud-panel-w` desktop panel | 288 px |
| `--hud-pill-h` bottom control bar | 40 px |
| `--hud-top-h` mobile top bar | 44 px |
| `--hud-sheet-peek-h` | 148 px |
| `--hud-sheet-mid-h` | 52 dvh |
| `--hud-sheet-full-h` | `100dvh − safe-top − safe-bottom − 64px` |

### 2.5 Motion tokens

- UI ease `--ease: cubic-bezier(.2,.7,.2,1)`.
- Durations: `--dur-fast 120ms` (hover/color), `--dur-mid 180ms` (popovers, page slides), `--dur-slow 260ms` (sheet detents, fades).
- Camera fly 1.4–1.6 s ease-in-out; follow chase eases toward the vehicle each frame.
- `prefers-reduced-motion: reduce` collapses UI transitions and disables vehicle glides and camera flights.

### 2.6 Route badges

- Rounded rectangle (bus convention), route color fill, text color chosen for ≥ 4.5:1 against the fill (`pickRouteInk`).
- Sizes: 16 px tall small chips in dense grids (`sm`), 24 px in lists and detail headers (`md`).
- Route colors on the map are adjusted only when they fall below 3:1 against the basemap surface (`ensureRouteContrast`).
- Never dim a badge by lowering the whole element's opacity; dimming must keep text ≥ 4.5:1.

---

## 3. Layout

### 3.1 Desktop (≥ 768 px)

- Full-bleed map, no top header bar.
- Floating left panel, 12 px inset, 288 px wide, glass. Contents: brand, live bus count, Routes / Buses / Alerts tabs, route filter and route badge grid.
- Global search field floating beside the panel (340 px wide), with `/` hint.
- Bottom-center control bar, 40 px: Near me, freshness ("Live · updated 12 s ago"), Alerts (count), Layers, Recenter.
- Selected vehicle or stop: detail card, top-right, 300 px wide, with Follow / Whole line and a NEXT STOPS timeline.
- Only one floating overlay (alerts drawer, layers popover, search results) should be open at a time.

### 3.2 Mobile (< 768 px)

- Top floating bar 44 px: brand, freshness, Layers.
- Search field below the top bar.
- Bottom sheet with grabber, detents peek 148 px / mid 52 dvh / full `100dvh − 64px − safe areas`; drag with velocity snap (0.5 px/ms); safe-area insets.
- Sheet tabs: Near me, Routes, Buses, Alerts. Tapping a tab while the sheet is at peek should raise it to mid so the tab content is visible.
- Selected vehicle or stop: card docked above the peek sheet (max 320 px wide), and the sheet returns to peek so the map stays visible.

---

## 4. Screens and pages

1. **Overview**: search, nearby stops with next arrivals, active / not-running routes, alerts summary.
2. **Search results**: grouped ROUTES, STOPS, PLACES; keyboard navigable (arrows, Enter, Escape).
3. **Route**: badge + name, shape highlighted on map with casing, buses on route, alerts for route; other vehicles dimmed.
4. **Stop**: name, routes serving, arrivals from TripUpdates (predicted), scheduled fallback styled muted.
5. **Vehicle**: route badge, headsign, vehicle id, fix age, Follow / Whole line, NEXT STOPS timeline.
6. **Alerts**: list grouped by route/type; tapping filters the map to the affected route.

---

## 5. States

| State | Treatment |
|---|---|
| Loading | Map visible immediately; panel shows skeleton bars (pulse 1.4 s); freshness shows "Connecting…" |
| Empty (no buses) | "No buses reported" + "No live vehicles are in the current feed. Try again shortly." |
| Empty search | "No routes, stops, or places match 'xyz'." |
| Location denied | Nearby section explains location is off and offers the map center |
| Stale feed (feed time > 90 s) | "Feed is stale" banner, "Last update … Positions may be out of date."; vehicles dimmed |
| Feed down / offline | "Feed offline" / "You are offline" banner; keep last positions |
| Partial API error | "Some data failed to load" banner with the failing part; inline error in the affected list ("Unable to load arrival times.") with retry where possible; never a blank panel |
| Vehicle disappeared | Fade out |

Error banners should clear automatically when the failing request succeeds on retry.

---

## 6. Map and vehicle rendering

- MapLibre GL JS over CARTO vector basemaps: Dark Matter (dark) and Positron (light), keyed via `VITE_CARTO_API_KEY` (see `docs/basemaps.md`). No watermark.
- Vehicles: GPU symbol layer (`cota-vehicles-symbol`) using an SDF "bus puck" (round body + forward nose) tinted per route, rotated by heading (`icon-rotate`, `icon-rotation-alignment: map`), with a halo ring for the selected vehicle. Size scales with zoom (LOD at zoom 10 / 14 / 18). Vehicles not on the selected route dim to 30 % opacity.
- Route shapes: selected route drawn with dark casing + route-color core; optional all-routes overview at low opacity.
- Stops: visible from zoom 14.
- Target refinement: route-number badges on vehicles at close zoom, so riders can identify a route without tapping.

---

## 7. Vehicle motion model

Inputs: GTFS shapes, trip → shape mapping (v2 static bundles), GTFS-RT VehiclePositions (`tripId`, `routeId`, lat/lon, `bearing`, `speed`, `timestamp`, `currentStopSequence`, `stopId`, `currentStatus`), TripUpdates. COTA feed cadence is about 30 s; per-vehicle fixes are often 20–60 s old.

### 7.1 Target model (Subwaze-derived, predictive)

1. **Shape index**: per-`shape_id` polylines with cumulative distance in local meters; `tripId → shapeId` from the trip bundle.
2. **Snap**: project each fix onto its trip shape near the previous position (window back 60 m, forward `max(800, 1.5·V·age)` m). Accept within 45 m; otherwise glide on raw position.
3. **Fix time** = vehicle `timestamp` (fallback feed time). Drop fixes not newer than the last accepted.
4. **Speed**: reported `speed` when > 0; else pace over the last 2–4 fixes; blend with route median. Cap around 25 m/s (≈ 56 mph).
5. **Predict**: `lead = clamp(now − fixTime, 0, 90)` s. Advance along the shape by `V·lead`, reduced by dwell (reserve ~15–25 s if the next stop is within 1,500 m); hold at the stop when `STOPPED_AT`. Bound with TripUpdates predictions.
6. **Animate**: per frame, move linearly along the shape toward the target over the vehicle's own fix interval (clamp 10–60 s); if late, continue at half rate up to one more interval. Never ease-out to a halt for a moving bus.
7. **Heading**: shape tangent averaged ±10 m; shortest-arc smoothing, max turn ~120°/s; keep last heading when stopped.
8. **Re-plan blend**: smoothstep over 600–3,000 ms proportional to correction distance.
9. **Jumps**: implausible correction or reversal → fade out ~1.2 s / fade in ~1 s at the new position.
10. **Stale**: fix age > 90 s → opacity ~55 % and "Updated 2 min ago" in detail; > 180 s or missing from 2 consecutive feeds → fade out.
11. **Lane offset**: optional 3 m right offset at zoom ≥ 15.
12. **Rendering**: motion module writes to the GL source once per frame; no React state per frame.
13. **Reduced motion**: update positions only when a fix arrives; no camera flights; fades ≤ 150 ms.

### 7.2 Implemented model (delayed interpolation)

The shipped engine (`client/src/domain/`) uses **delayed interpolation** instead of prediction: a playback clock renders vehicles ~32 s behind the newest fix by default (`DEFAULT_PLAYBACK_DELAY_MS = 32_000`), so each vehicle glides linearly along its shape between two real fixes over the real interval (clamped 8–60 s). Layers → Playback switches to "Live" (no delay). When the next fix is late, the vehicle coasts briefly (10 s) and then holds. Other constants: snap ≤ 40 m, heading difference ≤ 60°, max speed 45 m/s, max turn rate 180°/s, fade in/out 1.5 s, fade-over and blend 600–3,000 ms.

Delayed interpolation gives smooth, truthful motion at the cost of showing positions ~32 s further in the past. Prediction (7.1) remains the target if lower latency is wanted.

---

## 8. Component boundaries

Rule: vehicle positions never flow through React state per frame; the motion module owns them and writes to the map layer directly. React owns selection and UI only.

Current layout on `master`:

```
client/src/
  domain/        pure TS: motion engine (motionEngine, interpolate, snap, shape, heading,
                 outliers, lifecycle, playbackClock), detents, search, stopEta, routeColor,
                 freshness, feedStatus, vehicleDetail
  transport/     v2 live source: WebSocket + polling fallback, dedupe, clock sync, static assets
  map/           MapLibre init, vehicle GL layer + SDF puck, route/stop layers, follow camera
  ui/tokens/     design tokens and glass/focus/tabular utilities
  ui/hud/        HudShell, DesktopPanel, DesktopPillBar, MobileTopBar, MobileSheet (+ drag),
                 GlobalSearch/SearchBox/SearchResults, AlertsDrawer, LayersPopover,
                 VehicleDetailCard, StopEtaCard, NextStopsTimeline, RouteBadge, FeedBanners
  components/tracker/  TrackerMapSection, TrackerDetailDock (detail card placement)
  pages/tracker.tsx    composition
```

Keep new HUD pieces inside `ui/hud/`, map rendering inside `map/`, and pure logic inside `domain/` (enforced by the modular code guardrails in `README.md`).

---

## 9. Accessibility guardrails (WCAG 2.2 AA)

- Text contrast ≥ 4.5:1 on glass and on route badge fills, including dimmed/not-running badges and the light theme.
- Targets ≥ 44×44 px on touch (coarse pointers raise HUD controls to 44 px).
- Visible focus ring 2 px `--hud-focus`, offset 2 px.
- Viewport must allow pinch zoom (no `maximum-scale` / `user-scalable=no`).
- Keyboard: vehicles and stops reachable through list alternatives (Buses tab, search); Escape closes the topmost overlay, then clears detail/selection; `/` focuses search; arrow keys navigate results.
- ARIA structure: `listbox` contains only `option`/`group` children; group headings sit outside the listbox or use `role="group"`.
- Landmarks: search, attribution and overlays live inside landmarks.
- Sheet grabber is a slider/button that moves between detents with arrow keys; announce detent changes politely.
- Live updates: do not spam screen readers; announce selection changes only.
- `prefers-reduced-motion`: no glides, camera flights or pings. `prefers-reduced-transparency`: solid panels.

---

## 10. Visual QA checklist

- 1440×900 and 390×844, dark and light, reduced motion.
- Basemap loads cleanly with attribution only (no CARTO watermark); no stray text outside the app.
- Tokens match section 2 (panel 288 px, pill bar 40 px, top bar 44 px, detents 148 / 52 dvh / full).
- Vehicles glide between fixes without visible jumps; heading follows direction; reduced motion steps on fixes.
- axe-core: no serious/critical violations on home, search, detail, alerts, and mobile detents.
- Keyboard: Tab order, focus rings, `/`, Escape.
