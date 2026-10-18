# ELAN — The Evil Circus

Landing page for the ELAN college fest: a dark, front-facing 3D circus stage with a
theatrical curtain-opening intro, followed by scroll-driven storytelling.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm run lint
```

## What's on the page

1. **Loading** — a plain black screen while images, fonts and the 3D code load; it fades straight onto the closed curtains.
2. **Hero** (`src/components/Hero.tsx`, `src/three/*`) — a real 3D stage, not a backdrop:
   - **Free look:** drag (mouse, pen or touch), arrow keys, or the on-screen pad. The camera moves on a limited
     orbit around the stage: ±24° left/right, rising over the seats or crouching between them. Release has
     momentum; limits keep the camera inside the closed stage house so no empty space is ever shown.
     On touch, a sideways swipe explores and a vertical swipe still scrolls the page.
   - **Intro:** spotlight on the closed curtain → curtains part → lights come up, candles catch one by one →
     the extruded **ELAN** marquee is lowered from the fly on chains and its bulbs sputter on.
   - **Set dressing:** sculpted relief masks from the reference art (see-through eye holes), the porcelain-masked
     figure, a self-rocking chair, haunted mirror, jack-in-the-box, chandelier, lanterns, chains, cobwebs, torn bunting,
     abandoned follow-spot rig. GLB props are CC0 from Poly Haven — see `public/models/CREDITS.md`.
   - Every few seconds the lights black out: bulbs die, colour channels split, faces appear in the dark, the chair rocks
     harder and the porcelain figure snaps to face you. After the intro the spotlight follows your cursor.
   - Skip intro: button, scroll, or Space/Enter/Esc. Scrolling away closes the curtains and pushes into the seam.
   - `node scripts/hero-camera.mjs <url> <outDir> [--mobile]` drags the stage in every direction and saves screenshots.
   - **Haunting** (`src/three/dread.ts`, `src/three/Apparitions.tsx`): cold moonlight + one blood-red lamp, no warm stage
     light; bulbs die and stutter on their own clocks; something presses against the curtains from behind; the jester mask
     turns to watch you then jerks away; a star whips round and stops dead; a chain is yanked; the lantern swings with no wind.
     Clown figures with your mask artwork stand where only certain camera angles can see them (look from the right / left,
     crouch, rise) and appear only sometimes — they vanish the moment you move or the lights stutter. Writing on the inside
     wing walls is only visible from steep angles. `node scripts/hero-haunt.mjs <url>` finds and screenshots each one.
3. **Prologue** — pinned word-by-word reveal.
4. **Watcher** — pinned scene: a face surfaces from black, the lines are delivered, the bulb fails, *Smile.*
5. **The Cast** — pinned horizontal parade of the six theme characters (swipe on mobile).
6. **The Dark Room** — a black wall you explore with your cursor as a flashlight. Hold the light still and something steps into it.
7. **Ringmaster's Note** — clip-mask image reveal, line reveals, scroll-linked marquee of whispers.
8. **Finale** — house curtains close in on scroll around the Box Office ticket and footer.

Also site-wide: a custom cursor (reads DRAG over the stage), smoother lerp-based scrolling, elements that lean
into fast scrolling, and **opt-in sound** (nav toggle) — a synthesised broken music box, drone, blackout buzz and
curtain whoosh made with Web Audio (no audio files). Nothing plays until the visitor turns it on.

Built but not mounted for now: Events, Schedule, Headliners, Gallery and Sponsors (`src/components`).
To enable one, add it back in `src/App.tsx` and list its anchor in `src/data/nav.ts`.

## Content

All fest content is in `src/data/fest.ts`. The fest name comes from the project folder.
The year (2027), the theme title ("The Evil Circus") and every event, time and venue are **placeholders** and are marked provisional in the UI.

## Fallbacks & performance

- Quality tiers (`src/lib/device.ts`) control resolution, post-processing, fog and dust; integrated GPUs start one tier lower.
  After the intro, a PerformanceMonitor lowers resolution step by step and then drops post-processing (it never rebuilds the scene).
- `node scripts/perf.mjs` prints frame-time stats for the intro and each section.
  To force a tier, add `?quality=high|medium|low` to the URL.
- No WebGL, a GPU failure or a lost context → a CSS stage built from the supplied collage. The same intro timeline drives it.
- `prefers-reduced-motion` → no curtain choreography, no smooth scroll, and no scroll-scrubbed motion.
- Rendering pauses while the hero is off-screen.
- MSAA is off in the post-processing chain because it renders black on some integrated GPUs. SMAA is used on the high tier instead.

## Visual smoke test

With the dev server running:

```bash
node scripts/shots.mjs "http://localhost:5173/?capture" shots/desk
node scripts/shots.mjs "http://localhost:5173/?capture" shots/mob --mobile
node scripts/shots.mjs "http://localhost:5173/?capture" shots/rm --reduced
node scripts/shots.mjs "http://localhost:5173/?capture" shots/nogl --nowebgl
```

This drives a headless system Chrome or Edge through the intro, look-around and scroll, and prints console errors.
`?capture` keeps the WebGL drawing buffer so the screenshots include the canvas.

Design references for the theme are in `design-refs/`.
