# Campus map (`/campus-map`)

A 3D map of IIT Hyderabad, ported on 2026-12-13 from the ELAN beta site
(`ELAN_BETA_HOSTED-main/Frontend`: `src/pages/CampusMap`, `src/components/campus`, `src/features`, `src/lib/{geospatial,routing}`).

## What changed in the port
- **Fest night only.** The beta's Day / Dusk / Fest-night switcher, its mood cross-fade and the per-mood light presets are gone.
  Windows, lamps and signs get their night glow once when a chunk loads; the fest dressing is always lit.
- **Site look.** Colours come from `src/lib/palette.ts` (`PAL`) in the 3D scene and from the `--p-*` roles in CSS;
  type and buttons are the site's `.display`, `.eyebrow`, `.btn`. The beta's own top bar, logo and intro card are dropped: the site nav is used.
- **Performance.**
  - The page is a lazy route chunk; the three.js scene (`three/CampusScene.tsx`) is a further lazy chunk with its own `<Canvas>`, unmounted (context released) when the page is left.
  - The canvas renders on demand (`frameloop="demand"`).
  - Lights: one hemisphere and one directional moonlight. It casts shadows only on the `high` tier.
  - DPR comes from `qualitySettings` in `src/lib/device.ts`. The `low` tier skips the environment map, antialiasing, trees and benches, and streams building sectors by distance.
  - Searchlights (which animate every frame) are `high`-tier only.
  - `vite.config.ts` keeps the glTF/Draco loaders, MapControls and RoomEnvironment out of `three-vendor`, so the landing download does not grow.
- **Events** come from this site's `src/data/pages/competitions.ts`. Venues and times only appear once
  `public/campus-data/event-venues.json` gets `assignments` (ids are `ev-<competition id>`, e.g. `ev-tech-01`).
- **Dropped:** the satellite ground, the stylised off-campus surroundings (`context.json`), the mobile "Lite" building chunks
  (as large as the desktop ones), the developer-only debug panel.

## Types
The beta was untyped JavaScript. The modules here keep that code and start with `// @ts-nocheck`, so strict TypeScript
does not need ~5k lines re-typed. `src/pages/CampusMap.tsx` is the typed entry point.

## Assets (public/)
- `campus-3d/`: Draco-compressed `.gltf` + `.bin` chunks and shared WebP textures in `tex/`, with `manifest.json` (25 chunks, ~9 MB).
  Re-encoding with meshopt was tried and came out about 3× larger, so the Blender export's Draco is kept.
- `draco/`: the Draco WASM decoder (wrapper + `.wasm` only).
- `campus-data/`: OpenStreetMap-derived JSON (ODbL). Attribution is shown on the map.
- The `.blend` sources stay in the beta repo (`campus-3d/IITH_Campus.blend`).

## Fest ground and giant wheel (`three/FestNight.tsx`)

- The fest ground is the FOOTBALL + HOCKEY GROUND taken as one (ENU e 576..741, n 479..620), laid out to the organisers' blueprint of 2026-12-16
  (`LAYOUT` in `FestNight.tsx`; the marked-up satellite photo was traced onto the map through the badminton hall and the basketball court):
  - the pro-nite stage at the east end, facing west down the ground, with a thrust into a 13.9 m pit, the camera riser and the FOH tower on its axis;
  - 13 food stalls along the north edge (the help desk and first aid at its west end) and 6 down the west edge;
  - informals and experience-zone tents along the south edge, the informals arena (the blueprint's ellipse) in the north-west;
  - the backstage line through the deck's front, with two green-room cabins and a generator behind it;
  - three gates (main off the west road, participants and attendees at the south-west corner, artists off the north road round the
    north-east corner) with chevron routes;
  - the rides (carousel, pirate ship, drop tower, all moving) on the 40 m plot south of the ground.
- The pieces are a Blender kit, `public/models/campus-fest.glb` (431 KB, ~24k triangles), built by `scripts/blender/campus_fest.py`. The static pieces are
  merged into one mesh per material at load (about twenty draw calls); the stage and the rides' moving parts stay objects of their own. The kit loads under its
  own Suspense, so the rest of the map never waits for it.
- The show is drawn in code on top of the kit: the LED wall, side screens, LED trim, ELAN / nVISION banners, moving-head beams (lasers on high), the crowd,
  floodlight masts, a lit field wash, lit signs, festoon lights, fireworks. There are no real lights: everything that glows is unlit or additive.
- Giant wheel east of the Old Hostel Mess / Mess A (ENU 423, 668), facing the home view.
- Frame budget: one clock in `FestNight.tsx` keeps the on-demand canvas ticking at 30 fps on medium/high and 20 fps on low. It drives the show, the rides,
  the wheel, the fireworks, the searchlights and the chasing bulbs in `FestDressing.tsx`. Reduced motion slows the rides, the fireworks and the wheel.
- Show colours are the landing stage's set without its red. The home view (`HOME_VIEW` in `CampusMapApp.tsx`) looks from the south-south-east, so the fest
  ground (its stage three-quarter on) and the wheel open in frame.
