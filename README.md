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
| `/about` | `About.tsx` — the fest in scroll-lit text, figures, domains & leadership dealt as playing cards, theme, past artists, social cause, gallery | `about.ts` |
| `/events` | `EventsPage.tsx` — "To Be Announced Soon", what pronites, workshops, informals and Nexus are (sideways scroll), veiled headliners | `events.ts` |
| `/zonals` | `Zonals.tsx` — prize count-up, the carnival wheel that scroll turns through the five competitions, how it works, perks, figures, contacts | `zonals.ts` |
| `/competitions` | `Competitions.tsx` — category rings (filter), entry-ticket board, rulebook sheet, how to take part | `competitions.ts` |
| `/workshops` | `Workshops.tsx` — each workshop's poster held in place while its details scroll past | `workshops.ts` |
| `/accommodation` | `Accommodation.tsx` — what is included, charges and ID, getting to IITH with a map, FAQ | `accommodation.ts` |
| `/sponsors` | `SponsorsPage.tsx` — tiered marquee, why partner, sponsorship contact | `sponsors.ts` |
| `/contact` | `Contact.tsx` — inboxes, zonals desk, team, address and map, socials | `contact.ts` |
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
- `SectionHead`, `Ornament`, `Tba` (the dashed "To be announced" stamp), `DetailDialog` (the playbill sheet), `Faq`,
  `Stats` (count-up figures), `ArtistMarquee`, `WordReveal` (text lit word by word), `PlayingCard`, `Domains`.
- Styles: `page.css` and `content.css` (tokens from `src/styles/tokens.css`). Nav and footer are shared by every page.

## Home page

1. **The Admission** (`src/components/Loader.tsx`) — an antique evil-circus poster in a swaying spotlight with drifting
   dust. Its 34 marquee bulbs are the progress bar: they light as real work finishes (images, fonts, the 3D code, then
   the stage being built on the GPU). One bulb is dead, one stutters, the jester mask twitches and something glints in
   its eyes. When ready the house lights surge, the bulbs die, and the spot carries on to the closed curtain.
   "Enter with sound" is optional (audio never autoplays); "Skip intro" speeds everything up. Every asset task times out,
   and a hard cap raises the curtain after 25 s whatever happens. `node scripts/loader-test.mjs <url> [--slow] [--block-asset]`.
   **The gate** (`Loader.tsx`, `gate.css`): when loading is done, the poster dims behind a booth's cracked glass and an ADMIT ONE ticket is slid
   under it, stamped with the visitor's local time. *Enter* tears the stub; nobody is kept waiting (it tears itself after a few seconds, and at once
   for Skip, reduced motion or any key or scroll).
2. **The Midnight Midway** (`src/components/Hero.tsx`, `src/lib/scenes.ts`, `src/three/show/*`) — "a circus that closed in 1927 and still opens every
   night at midnight". The hero is one viewport and a short sequence of **scenes**, not a scrubbed scroll:
   - **Scenes** (`src/lib/scenes.ts`): 0 outside on the midway · 1 into the ring · 2–5 the four acts · 6 the way out. One gesture (a wheel notch, a
     trackpad flick, one swipe, ↓/↑, PageDown/PageUp, Space) plays exactly one scene as a short timed film (`stage.show` tweened between anchors with
     GSAP); nothing moves only because the visitor keeps scrolling. A trackpad's momentum tail is one gesture (a new gesture is a pause followed by a
     stronger event, a long silence, or a sharp surge); reversing mid-move turns back from where it is; at most one step is queued. Scene dots with an
     "Act II of IV" counter, `#act-clown`-style deep links, scrolling down on the last scene hands the page back (Lenis restarts) and scrolling up from
     below re-enters at the last act. Wheel events are taken in the capture phase while the hero is engaged, so Lenis never sees them.
     Reduced motion: the same scenes as cuts, card in place. Dev hooks: `window.__elan.goToScene(i, instant)`, `__elan.setShow(p)`.
   - **One timeline:** `src/lib/showTimeline.ts` is still a pure function from a progress value to the current beat; the scene controller drives that
     value instead of the scroll position, so every moment stays reversible. `holdProgress(i)` and `throwProgress(i)` are the acts' anchors.
   - **Outside** (`Outside.tsx`): the tent is sunk into the ground (its seating rake is dug in), so the midway runs level with the top of the seats
     (`GROUND_Y`) and the flap opens onto the head of the aisle. A fogbound dirt avenue with wet patches, festoons of tungsten bulbs (dead ones, and one
     string with something running along it), painted sideshow banners on poles, a low moon, and the big top lit from inside with the four performers
     rehearsing as **giant shadows on the canvas** (their cut-out art sampled as silhouettes in the canvas shader). The ELAN & NVISION marquee hangs over the
     flap; the signpost and the jack-in-the-box stand at the fork; the stalls (`Midway.tsx`) line the avenue.
   - **The ring's house** is empty (`House.tsx`): benches dissolving into black, programmes left on them, and one still **watcher** in silhouette whose
     eyes catch the light, in a different seat every act, across the ring from the camera.
   - **The acts as painted banners** (`PaintedBanner.tsx`): each act's sideshow banner drops from the rigging on its ropes and unrolls, and the
     performer swells out of it as a **high relief** (about 0.4 m deep at the head, from `<id>-depth.webp`: rounded cross-sections sized to each
     limb's width, a fuller dome for the head), lit for real from the depth's normals (key from the spot's side, cavities in shadow, the act's colour
     on the turning edges) and casting a shadow on the banner; a slow camera arc once the act settles shows the volume turn. The
     client's painting comes alive (a smooth warp around its own joints from `ghosts.json`: breathing, a head that turns towards the cursor, arms and
     hem that stir), lit only by the spot's pool, in its true colours; the act's colour lives in the fog and the light around it. The card leaves the
     painted hand. Between acts the house cuts to black (`show.cut`) and only the handprints on the curb glow.
   - **The card** (`cardArt.ts`): a real playing card, bone stock, black ink, a blood-red suit, foil only on the edge; still drawn after the grade.
   - **The way out**: backing up the aisle and through the flap facing the tent, the festoon bulbs die one by one towards you, the flap falls shut, one
     huge silhouette fills the door and turns to look at you, and a painted board reads JANUARY 8 · 9 · 10. COME BACK.
   - **Light and grade**: black is black. No ambient fill beyond a whisper of moon (the old hemisphere/house/IBL fill is down to almost nothing), a
     curve after AgX (`Grade.ts`: black point, perceptual S-curve, cold deep shadows, red halation on high), grain. The site-wide CSS grain blends with
     `overlay` so it never lifts the blacks.
   - **Nothing smooth** (`weathered.ts`): every set material within reach of the camera gets world-space colour variation, roughness break-up and
     chips through the paint (to wood, rust or plaster).
   - **Two zones** (`Zone.tsx`): the inside of the tent and the midway are on separate camera layers, and the camera draws only the half it can see
     (both at the door). Lights stay on the default layer so nothing recompiles.
   - **The look** (`src/three/look.ts`): "The Midnight Big Top", look-dev variant A, *moonlit cold*. A cold world (moonlight, bruise-violet shadows) where warmth is only
     the bait: bulbs, the follow-spot, the candy stripes, the ticket. AgX tone mapping keeps reds red. Every colour the restyle uses lives in this one file; `?look=before`
     shows the original gilt stage, `?look=uv` / `?look=sodium` the rejected variants. `restyleScene()` takes the gilt out of anything still built with it.
   - **The tent** (`BigTop.tsx`, canvas painted in `tentArt.ts`): red and bone gores converging on the king poles, stained, patched and torn, with moonlight in the tears.
     The shell is unlit and unfogged, so its light is in the paint and the low tier gets the same tent. Rope rigging, pulleys and sandbags, a truss of old cans, bulb
     strings with dead and stuttering bulbs, empty trapezes still swinging, a small ring curtain where the performers enter. The aisle's wooden marquee arches carry
     hand-painted boards (THIS WAY, NO REFUNDS) and light up as you approach.
   - **The ring** (`Turntable.tsx`, textures in `ringArt.ts`): sawdust inside a red-and-bone curb (stencilled numbers, one says NO RETURN), footprints, a drag mark,
     popcorn and torn tickets, each performer's suit painted under their striped tub; an earth bank below the curb with a sagging rope on iron posts and footlights.
     The ring and performers rotate on scroll; the radii are those of the old turntable, so the marks, the camera path and the AO bake (`turntable_ao.py`) still line up.
   - **The broken carousel** (`CarouselCore.tsx`, modelled in Blender): a drum of warped mirrors (three blacked out), eight barley-twist poles, six painted horses (one
     headless, one down to its ribs, one slid down its pole), a bent empty pole, and the torn striped canopy (`StageCrown.tsx`) at 5.6 m. The mirrors reflect the tent,
     captured once from inside the drum when the house lights first come up.
   - **The midway** (`Midway.tsx`, modelled in Blender): ticket booth with a cracked window, popcorn cart, high-striker, cage wagon with bent bars, knife-thrower's wheel and
     DO NOT FEED crates on the cross-aisle landing, under green gas lamps.
   - **Light and atmosphere** (`Direction.tsx`, `Atmosphere.tsx`, `Moments.tsx`): a hard follow-spot with a visible, dusty cone; moonlight shafts through the roof
     tears; a cold fill on the ring; each act's colour world (Ringmaster blood red and tungsten, Clown candy red and sick green, Jester ultraviolet and magenta,
     Magician absinthe and emerald) blended into the ambient light, the under light and the fog as the camera arrives; film grain. In a blackout the house dies
     and what is left is ultraviolet paint (SMILE, WE SEE YOU, handprints on the curb) and eyes in the seats, some of them a row closer after every blackout.
     A red balloon drifts up the aisle against the draught.
   - **The house** (`House.tsx`, modelled in Blender): about five thousand seated figures on benches up the rake (top hats, bowlers, bonnets, a few children),
     instanced per figure and wedge so the wedges behind the camera are culled. In the dark look they are silhouettes; only the nearer rows catch the moon on their
     edges. The nearest turn their heads to watch you walk down the aisle. The low tier keeps the painted rows (`Audience.tsx`).
   - **Motion**: between acts the house cuts to black while the ring carries the next performer round, and the eyes and UV paint come up in the dark
     (`show.cut`); the carousel turns by itself, slowly, catching now and then; the canopy, valance and ring curtain move in a draught (`wind.ts`);
     the title marquee swings on its chains; the camera drifts like a hand-held one, with the faintest roll. Reduced motion stills all of it.
   - **The 3D bodies** (`Performer.tsx`, `poses.ts`, the original look): the Ringmaster, Evil Clown, Two-Faced Jester and Magician. `scripts/cast-cutout.py` then `scripts/build-cast.py` (needs numpy, scipy, opencv-python-headless) inflate the art in `design-refs/cast/` into skinned volumes with a real skeleton; joint positions are in `JOINTS` in that script.
   - **The card** (`ThrownCard.tsx`, `cardArt.ts`): one physical 3D card, thrown past the lens, landing as the event panel. The real Register link is projected over the printed button each frame.
   - **Card content:** `src/data/pages/show.ts` picks a zonal competition for each performer and can override any field.
   - Drag or the arrow keys lean the view within limits; scroll stays in charge. Reduced motion and no-WebGL get the resting stage and an ordinary list of the same cards.
   - `node scripts/scene-checks.mjs` checks the scene controller (one gesture = one scene, a momentum burst = one scene, reversal, keys, dots, hash, release and re-entry, deep link, touch, reduced motion); `node scripts/show-checks.mjs` checks the Register link, drag limits, reversibility, the hand-off to the page, phone and reduced motion; `node scripts/show-test.mjs` saves frames by progress; `node scripts/slice-record.mjs` records the landing driven by real wheel notches (video and frame strip).
   - The signpost, jack-in-the-box and marquee from the earlier stage now stand outside, on the midway (the marquee over the flap). The earlier set's modules (`Stage`, `Tent`, `Proscenium`, `Props`, `Horror`, `Apparitions`, `Lights`, `Dust`, `CameraRig`) are no longer rendered.
   The signpost, ticket and clown notes below still apply:
   - **Free look:** drag (mouse, pen or touch), arrow keys, or the on-screen pad. The camera moves on a limited
     orbit around the stage: ±24° left/right, rising over the seats or crouching between them. Release has
     momentum; limits keep the camera inside the closed stage house so no empty space is ever shown.
     On touch, a sideways swipe explores and a vertical swipe still scrolls the page.
   - **Intro:** spotlight on the closed curtain → curtains part → lights come up, candles catch one by one →
     the **ELAN & NVISION** marquee (the design's lettering, traced and extruded) is lowered from the fly on chains, its bulbs
     sputter on, and the clown bursts out of his box.
   - **Signpost** (`src/three/Signpost.tsx`): the design's signpost as a brass post with four thick, separately swinging signs and
     a real bulb on every painted one. The board shows a live countdown to `fest.startsAt`. Clicking **About**, **Theme** or **Pronite**
     leans the camera in and opens a ticket overlay.
   - **Ticket overlay** (`src/components/TicketDialog.tsx`, content in `src/data/pages/home.ts`): a real page over the stage with live text,
     not an image. Back or Esc tears off the ringmaster's stub and drops it away. The same tickets open from text buttons for
     keyboards, screen readers, phones and the no-WebGL stage.
   - **Clown** (`src/three/Clown.tsx`): a built jack-in-the-box with hinged flaps and a working spring. The painted head is sculpted into relief,
     with a real nose, burning eyes and a moving tongue. He lunges now and then, and if you click him.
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
3. **Prologue** — a word-by-word reveal that plays once when it comes into view (no pinned stretch).
4. **Watcher** — a short film that plays once: a face surfaces from black, the lines are delivered, the bulb fails, *Smile.*
5. **The Dark Room** — a black wall you explore with your cursor as a flashlight. Hold the light still and something steps into it.
6. **Ringmaster's Note** — clip-mask image reveal, line reveals, scroll-linked marquee of whispers.
7. **Finale** — house curtains close in on scroll around the Box Office ticket and footer.

Also site-wide: a custom cursor (reads DRAG over the stage), smoother lerp-based scrolling, elements that lean
into fast scrolling, and **opt-in sound** (nav toggle) — a synthesised broken music box, drone, blackout buzz and
curtain whoosh made with Web Audio (no audio files). Nothing plays until the visitor turns it on.

## Content

- Fest-wide facts are in `src/data/fest.ts`, and each page's content is in `src/data/pages/<page>.ts`. Replace values in place;
  no component code needs to change. Empty values render as "To be announced", and empty links hide their button.
- **From the fest's current site** (`Elan_Beta_Hosted-main`): About text, domains and heads, fest figures, past artists, social cause, Zonal Eliminations,
  workshops, accommodation details and FAQ, emails and phone numbers.
- **From the design:** the dates (January 8, 9, 10). The year 2027 in `fest.startsAt` matches the zonals' "Elan & nVision 2027".
- **Placeholders:** the competitions list (slots until this year's are published), sponsors (an empty list, so the marquee shows open slots), the events
  line-up, the sponsorship brochure, and the theme story. Each is marked in its data file and shown as TBA in the UI.
- **No photographs from past editions.** The gallery and Events page use the theme artwork; `public/assets/site/` holds only this year's zonal art and workshop posters
  (`python scripts/prep-site-content.py <assets folder>` regenerates them).

## Blender assets

The carousel core, the seated audience and the stage's baked ambient occlusion come from `asset-src/blender/elan-stage.blend`, and every one of them
is rebuilt by a script in `scripts/blender/` (run inside Blender: through the MCP add-on, or `blender asset-src/blender/elan-stage.blend --python <script>`):

| Script | Writes | Then |
| --- | --- | --- |
| `carousel.py` | `asset-src/blender/carousel_raw.glb`, `bake/carousel_ao.png` | `node scripts/blender/pack-glb.mjs asset-src/blender/carousel_raw.glb public/models/carousel.glb` and `--webp …carousel_ao.png public/assets/stage/carousel-ao.webp 80 1536` |
| `audience.py` | `asset-src/blender/audience_raw.glb` (six figures, their LODs, a bench; AO in the vertex colours) | `node scripts/blender/pack-glb.mjs asset-src/blender/audience_raw.glb public/models/audience.glb --float-positions` |
| `turntable_ao.py` | `bake/turntable_ao.png` (ring floor and the earth bank, top-down) | `node scripts/blender/pack-glb.mjs --webp …turntable_ao.png public/assets/stage/turntable-ao.webp 82 1536` |
| `props.py` | `asset-src/blender/props_raw.glb`, `bake/props_ao.png` (the stalls, built round the old landing; `StageScene` stands them out on the midway) | `node scripts/blender/pack-glb.mjs asset-src/blender/props_raw.glb public/models/props.glb` and `--webp …props_ao.png public/assets/stage/props-ao.webp 80 1536` |
| `campus_fest.py` (headless: `blender -b --factory-startup -P scripts/blender/campus_fest.py -- asset-src/blender/campus_fest_raw.glb`) | the campus map's fest-ground kit, built to the organisers' blueprint: the pro-nite stage with its thrust, FOH tower, camera riser, stall, zone tent, informals arena, green-room cabin, gate, generator, carousel, pirate ship, drop tower | `node scripts/blender/pack-glb.mjs asset-src/blender/campus_fest_raw.glb public/models/campus-fest.glb --keep-nodes --float-positions` |

- `asset-src/` is git-ignored, so the `.blend` and raw exports stay local; the scripts are the source. On a fresh clone, save an empty file as
  `asset-src/blender/elan-stage.blend` first (the scripts find the repo from it) and run `carousel.py` before `turntable_ao.py`, whose bake needs the carousel.
- `carousel.py` paints the horses in vertex colours (`paint_horse`), exported as `COLOR_0`; the enamel material in `CarouselCore.tsx` uses them.
- Through the MCP add-on, UV operators other than `smart_project` fail their context check, so packing in `carousel.py` is best effort; joins use a context override.
- `helpers.py` holds the shared lathe/tube/bake helpers. Radii in `turntable_ao.py` must match `Turntable.tsx`; the map's span is `TURNTABLE_AO_SPAN` in `src/three/bakedAo.ts`.
- `pack-glb.mjs` welds and meshopt-compresses the geometry and keeps every vertex attribute: the AO maps are attached in code, so no material in the file "uses" the UVs.
- three.js only lets `aoMap` dim indirect light, and the tent is lit almost entirely by direct lights, so `albedoAo()` in `bakedAo.ts` also multiplies the bake into the surface colour.
- `node scripts/stage-probe.mjs <progress> <out.png> [snippet.js]` opens the stage at a scroll position, runs a snippet against the live three.js scene and saves a frame.

### The 3D cast

The four performers are real 3D bodies built from the same drawings, and they drive exactly like the old inflated figures did:

1. `scripts/blender/hunyuan_shape.py` turns each cut-out in `design-refs/cast/cut/` into an untextured shape with Tencent's Hunyuan3D-2mini, run locally on the CPU
   (setup steps are at the top of the script; about 9 minutes a figure, and it fits in a few GB of RAM). The four raw shapes used now are kept in
   `asset-src/blender/cast-gen/`, so step 3 can be re-run without regenerating.
2. `python scripts/blender/pad-cast-art.py` makes edge-padded copies of each drawing (`<id>-{color,back}-solid.webp`): a solid body is a little larger than the
   drawing from some angles, so the colour has to carry on past the outline.
3. `scripts/blender/cast3d.py` (in Blender, with `ID` and `GEN` set) fits the shape's front silhouette onto the drawing, projects the drawing onto the front and the existing back
   texture behind, puts the existing skeleton inside (joints keep their place on the drawing and take their depth from the body), skins it with Blender's automatic
   weights, and writes `public/models/cast/<id>.bin/.json` in the format `Performer.tsx` already reads, with `"solid": true`. The flat figures are kept in
   `asset-src/blender/cast-flat/`; copy them back to return to them.

`Performer.tsx` only changes for `solid` figures: it loads the padded art and drops the outline cut-out. The poses in `poses.ts`, the cloth sway and the card-throw grip are unchanged.
Hunyuan3D-2 is under the Tencent Hunyuan 3D 2.0 Community License: its output may not be used or displayed in the EU, the UK or South Korea (see `public/models/CREDITS.md`).

## Design art

The design files are in `design-refs/hero-2027/`. `python scripts/prep-design-art.py` turns them into what the site uses: the traced lettering,
the signpost and clown cut-outs, the painted bulb positions, the clean ticket paper and the ringmaster stub (written to
`public/assets/design/` and `src/three/art/`). It only needs re-running if that art changes. Live text uses Pirata One (closest match to the
design's lettering, with digits from Germania One because Pirata's zero reads as an 8) and Gelasio (the ticket's body text). `node scripts/hero-design.mjs <url> <outDir> [--mobile]` clicks the real 3D About sign and
checks the overlay.

## Fallbacks & performance

- Quality tiers (`src/lib/device.ts`) control post-processing, fog, dust, shadows and the number of visible moon shafts (high 5, medium 2, low 0).
  The low tier has no post-processing at all, so the look is carried by the painted canvas, the baked AO and the emissives. Resolution is separate: the stage starts as close to the
  screen's native density as the tier's pixel budget allows (never below 1x) and a PerformanceMonitor climbs towards native (up to 2x, or 2.5x on the high tier)
  when there is frame time to spare. It only lowers resolution below about 26fps, and it never goes under 1x, which is what used to cause the pixelation.
- `src/three/Sharpen.ts` is a contrast-adaptive sharpen that also carries the blackout's colour split, so the two share one pass. It must stay first in the effect chain.
- `node scripts/perf.mjs` prints frame-time stats for the intro and each section.
  To force a tier, add `?quality=high|medium|low` to the URL.
- No WebGL, a GPU failure or a lost context → a CSS stage built from the supplied collage. The same intro timeline drives it.
- `prefers-reduced-motion` → no curtain choreography, no smooth scroll, and no scroll-scrubbed motion.
- Rendering pauses while the hero is off-screen.
- MSAA stays off in the post-processing chain: on integrated GPUs it renders black or leaves invalid pixels that bloom smears into large white blocks.
  SMAA is used instead, with its edge threshold lowered for this dark scene.
- `node scripts/sharp-test.mjs <url> <label> [--dsf=2] [--mobile]` reports the real render resolution, frame time and a sharpness score. Only compare scores
  at the same density, and remember that grain and blackouts move the number, so look at the saved image in `shots/sharp/` too.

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

### Art for the acts

`python scripts/build-ghosts.py` crops each cut-out in `design-refs/cast/cut/` to its figure, clears the paper showing through the Ringmaster drawing,
writes `public/assets/cast/<id>-ghost.webp` (2048 px, alpha) and `<id>-depth.webp` (the relief: a numpy distance transform of the silhouette,
rounded per part, the head and chest domed; its depth in metres is `depth` in the JSON), and records the figure's joints in `src/three/show/ghosts.json` (the pivots of the living
painting and the hand the card is thrown from). The same art is the shadow play on the tent and the pictures on the midway's banners.
`public/assets/stage/fallback-midway.webp` (the no-WebGL stage's backdrop) is a still of the midway taken from the 3D stage.
