# ELAN — The Evil Circus

Website for ELAN (Elan & nVision, IIT Hyderabad): a dark, front-facing 3D circus stage on the home page with a
theatrical curtain-opening intro and scroll-driven storytelling, plus static, fast inner pages.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm run lint
```

## Pages and routes

| Route | Page (`src/pages/`) | Content (`src/data/pages/`) |
| --- | --- | --- |
| `/` | `Home.tsx` — loader, 3D stage, story sections, "Choose your act" index | `../fest.ts` |
| `/about` | `About.tsx` — statement, four pillars, theme, figures, past editions, vision, gallery | `about.ts` |
| `/events` | `EventsPage.tsx` — headliner veils, poster wall (pro shows, performances, attractions, activities), schedule | `events.ts` |
| `/competitions` | `Competitions.tsx` — category rings (filter), entry-ticket board, rulebook sheet, how to take part | `competitions.ts` |
| `/workshops` | `Workshops.tsx` — one editorial row per session with its details and registration | `workshops.ts` |
| `/accommodation` | `Accommodation.tsx` — facilities, stay options, getting here, guides, FAQ | `accommodation.ts` |
| `/sponsors` | `SponsorsPage.tsx` — tiered marquee, why partner, sponsorship contact | `sponsors.ts` |
| `/contact` | `Contact.tsx` — who to write to, team cards, address and map, socials | `contact.ts` |
| anything else | `NotFound.tsx` | — |

- Routing is a small History-API router (`src/lib/router.tsx`: `Link`, `navigate`, `usePath`). The site map — paths, nav
  labels and tab titles — is `src/data/nav.ts`, and `src/pages/routes.ts` maps each path to its lazily loaded page.
  Each page is its own chunk, so the three.js stage downloads only when the home page is opened.
- Moving between pages, velvet curtains close over the old page while the next page's code loads, then open on the new one
  (`src/components/page/RouteCurtain.tsx`). With reduced motion the pages swap instantly.
- Coming back to the home page skips the loader and replays the short curtain intro.
- **Hosting:** these are real URLs (`/events`), so the host must serve `index.html` for unknown paths (an SPA fallback).
  Vite does this in `dev` and `preview`. In production use e.g. Netlify `/* /index.html 200`, a Vercel rewrite to `/index.html`,
  or nginx `try_files $uri /index.html;`.

### Shared building blocks (`src/components/page/`)

- `PageHero` — the top of every inner page: act number, letter-by-letter headline, script line, theme art in a lit arch.
- `PageBody` + `useReveals` — scroll animation by attribute: `data-reveal="chars|lines|up|stagger|mask|draw"` and
  `data-parallax="n"`. Uses the same GSAP curves as the home page and does nothing under reduced motion.
- `SectionHead`, `Ornament`, `Tba` (the dashed "To be announced" stamp), `DetailDialog` (the playbill sheet), `Faq`.
- Styles: `page.css` (tokens from `src/styles/tokens.css`). Nav and footer are shared by every page.

## Home page

1. **The Admission** (`src/components/Loader.tsx`) — an antique evil-circus poster in a swaying spotlight with drifting
   dust. Its 34 marquee bulbs are the progress bar: they light as real work finishes (images, fonts, the 3D code, then
   the stage being built on the GPU). One bulb is dead, one stutters, the jester mask twitches and something glints in
   its eyes. When ready the house lights surge, the bulbs die, and the spot carries on to the closed curtain.
   "Enter with sound" is optional (audio never autoplays); "Skip intro" speeds everything up. Every asset task times out,
   and a hard cap raises the curtain after 25 s whatever happens. `node scripts/loader-test.mjs <url> [--slow] [--block-asset]`.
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
   - **Haunting** (`src/three/dread.ts`, `src/three/Apparitions.tsx`): warm theatre key, cool fill, red under/back light; bulbs die and stutter on their own clocks; something presses against the curtains from behind; the jester mask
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

## Content

- Fest-wide facts are in `src/data/fest.ts`, and each page's content is in `src/data/pages/<page>.ts`. Replace values in place;
  no component code needs to change. Empty values render as "To be announced", and empty links hide their button.
- **Verified** (from the official site, elan.org.in): the fest's identity (Elan & nVision, IIT Hyderabad's three-day
  techno-cultural fest), the general email, the official social accounts, the campus address and the directions to campus.
- **Placeholders:** the year (2027), the theme title, and every event, competition, workshop, headliner, sponsor, contact person,
  price, date, venue, registration and rulebook link. Each is marked in its data file and shown as TBA or "Placeholder" in the UI.
  Sponsors are an empty list, so the marquee shows open slots.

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
node scripts/routes-test.mjs http://localhost:5173 shots/routes
```

This opens every route directly on desktop and mobile. It checks the heading, nav state, horizontal overflow, console errors,
that every reveal finishes, and that the page scrolls to the footer. It then clicks through the nav (curtain, Events vs
Competitions, filters, detail sheet, back button), checks the 404 page and the mobile menu, and leaves and returns to the 3D home.

```bash
node scripts/shots.mjs "http://localhost:5173/?capture" shots/desk
node scripts/shots.mjs "http://localhost:5173/?capture" shots/mob --mobile
node scripts/shots.mjs "http://localhost:5173/?capture" shots/rm --reduced
node scripts/shots.mjs "http://localhost:5173/?capture" shots/nogl --nowebgl
```

This drives a headless system Chrome or Edge through the intro, look-around and scroll, and prints console errors.
`?capture` keeps the WebGL drawing buffer so the screenshots include the canvas.

Design references for the theme are in `design-refs/`.
