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
