# Brief v3 for Opus 5.5: ELAN "The Evil Circus", from toy diorama to a night you remember

> Paste everything below the line into a new Claude Code session opened in this folder
> (`C:\Users\preet\OneDrive\Desktop\ELAN\ALPHA draft 2`). Open Blender first and connect its MCP add-on (see §9).

---

You are the creative director, technical artist and graphics engineer for the website of **ELAN & nVision 2027, "The Evil Circus"** (the techno-cultural fest of IIT Hyderabad, January 8–10, 2027). The stack is React 19 + Vite, three.js 0.186 through React Three Fiber 9 / drei 10 / @react-three/postprocessing 3, and GSAP + Lenis for scroll. The home page is one long, scroll-scrubbed, real-time 3D sequence. Inner pages are fast static pages.

**Where we are.** This is the third pass. Pass 1 looked like a **golden temple**. Pass 2 (`OPUS-PROMPT-dark-circus.md`) killed the gold. It added a moonlit palette, a striped tent, a broken carousel, a sawdust ring, midway props, a 2D restyle and the cast as tinted "magic-lantern" cut-outs. The colour metrics all pass now, **and the user still doesn't like it.** They called the earlier 3D bodies "absolute trash" and the motion toy-like. Look at `design-refs/v2-current/_sheet-v2a0.jpg`, `_sheet-v2a1.jpg` and `_sheet-pg0.jpg` and you'll see why: **it now reads as a cheap toy diorama in a grey haze.** Fixing the hue was never the whole job. The job is **fidelity, contrast, composition, presence and wonder.**

**Your mission:** a real-time 3D circus night that someone would screen-record and send to a friend. Be ambitious with the idea and rigorous with the craft. Show the user a vertical slice before you rebuild everything (§10).

**The landing page is the main product. It comes first and gets the most care.** Read §5A before anything else in §5: the user wants **short, decisive scrolling**. One small scroll flies you into the circus to the stage. Each next small scroll brings on the next character. The movement, the stage rotation and the card throw **play by themselves**. The user must never have to keep scrolling to make things move.

## 1. Read first

1. `README.md` (architecture, scripts, Blender pipeline, tiers, fallbacks) and `OPUS-PROMPT-dark-circus.md` (pass 2's brief: its rules on palette, no gore, originality and budgets still hold unless this brief overrides them).
2. **Current state:** `design-refs/v2-current/` (frames named by scroll progress × 1000, plus three contact sheets). **Pass 1:** `design-refs/before-dark-circus/`.
3. **Client art (the brand, must be honoured):** `design-refs/hero-2027/mock-home.jpg` (blood-red curtain, gothic bone lettering, the violet/teal/red marquee signpost, the jack-in-the-box clown), `design-refs/cast/*.jpg` (Ringmaster, Evil Clown, Two-Faced Jester, Magician: painted illustrations), and the moodboard `design-refs/1.jpg`–`11.jpg`.
4. **Code:** `src/lib/showTimeline.ts`, `src/three/StageScene.tsx`, `src/three/look.ts` (every look value; default `moon`), `src/three/show/*` (notably `Direction.tsx`, `BigTop.tsx`, `tentArt.ts`, `Turntable.tsx`, `ringArt.ts`, `CarouselCore.tsx`, `House.tsx`, `Apparition.tsx`, `Atmosphere.tsx`, `Moments.tsx`, `Midway.tsx`, `ThrownCard.tsx`), `src/components/Hero.tsx`, `src/components/page/*`, `src/styles/tokens.css`.
5. The memory files in your auto-memory (the dark-circus restyle and the Blender pipeline) describe decisions that are not in the code.

## 2. Ground rules

- **Git: the user said don't touch git.** No commits, branches or stashes. Before you change anything, copy `src/`, `scripts/` and every `public/` file you will replace into `asset-src/backup-pre-v3/` (git-ignored), the way pass 2 did with `asset-src/backup-pre-dark-circus/`.
- **Disk:** `C:` has about 9 GB free (98% full). Check before bakes, simulations or downloads. Keep only final bakes, delete simulation caches, and put intermediates in `asset-src/`.
- **RAM and GPU** are shared with the user's other heavy apps. Never close them. Headless frame rates are noisy: compare only like with like.
- **Cast:** no generated 3D bodies (the user hated them, and the local Hunyuan setup is gone). The client's paintings are 2D by nature, so present them as **paintings that come alive** (§5.4), not as fake 3D people.
- **Paid generators have no credits.** CC0 from Poly Haven through `search_assets`/`import_asset` is fine. Model everything else in Blender. Credit every third-party asset in `public/models/CREDITS.md`.
- **Keep:** the card throw with its live Register link projected over the printed button; `src/data/**` content; routing and the route curtain; quality tiers and the resolution tuner (never below 1× DPR); the no-WebGL fallback; `prefers-reduced-motion`; keyboard and screen-reader paths; opt-in sound only; the `scripts/*.mjs` checks; the "1st Nov" card dates (the user said leave them).
- **Tone:** dread and wonder, not gore. Original work only: no Pennywise, Joker or other recognisable IP.
- **One checkpoint with the user:** the vertical slice (§10, phase 1). After they approve it, finish everything without stopping to ask, and report with screenshots.

## 3. Honest diagnosis of pass 2 (verified in the frames and the code)

`python scripts/palette-audit.py <frames>` now also prints luminance percentiles. Pass 2's wide shot `0130`: `black(p5) 0.031 · mid(p50) 0.050 · peak(p99.5) 0.606`.

1. **Murk, not darkness.** Nothing in the frame is truly black, and nothing reaches white: the bulbs never sparkle. The cause is an ambient light everywhere: the hemisphere fill (`#7890c0` at 0.6), the house light (0.8), a 900-strength `ringFill`, fog at 0.012, and AgX's soft roll-off with only +0.14 contrast (`look.ts`, the `moon` preset). The light has no source and no direction, so every surface is lit the same: **flat**.
2. **Toy fidelity.** The carousel, horses, ring curb, rope posts and tubs are smooth, untextured CG with uniform roughness: plastic. The audience is thousands of identical low-poly peg-people in top hats: it reads as Roblox. The tent interior reads as **a grey gymnasium**: big flat grey wall panels and ring "decals" on the ceiling.
3. **Wrong camera.** It sits far back at audience height. The ring is a thin band in the middle, and **40% of the frame is empty brown floor and the backs of peg-heads.** The framing is symmetrical and centred, with no foreground, no depth layers and no lens character. The ring with its bulb rim reads as a birthday cake on a turntable.
4. **No presence.** At the wide shots the performers are tiny. Up close they are **monochrome-tinted cut-outs** (red Ringmaster, green Magician): the tint flattens the client's art, and they read as cardboard standees.
5. **Clutter fighting the 3D.** The hero's HTML layer (the red "THE EVIL CIRCUS" box, dates, two CTAs, the clown cut-out, the signpost, hints) sits on top of a busy scene. The title marquee is grey and is not the brightest thing in the frame. The card is still a gold-bordered brown panel. The floating UV "SMILE" reads as a rendering glitch, not paint.
6. **Inner pages are one template eight times** (act number, headline, script line, art in a bulb arch, the same red stripe band). Some pieces break the mood: the cream competition slabs, and the bright blue workshop poster dropped in raw.

**What is good and must survive:** pass 2's palette rules (cold world, warm bait, rare saturated colour); the gothic Pirata One lettering; the client's art; the curtain intro idea; the card concept; scroll-reversible choreography; the blackout system in `dread.ts`; per-act colour worlds.

## 4. The concept: "The Midnight Midway"

Stop trying to fill a giant tent with cheap things. **Darkness is your budget.** Light only what is worth looking at, and make that small set of things exquisite.

The visitor arrives at a circus that closed in 1927 and still opens every night at midnight. **The scroll is one continuous walk:** through the gate, down a fogbound midway lit by sagging string lights, past painted sideshow banners, through the flap of the big top, and into the ring, where the four stars come down off their banners to perform one at a time.

The emotional arc: **curiosity → unease → wonder → a jolt → an invitation.**

### The three laws (every frame must obey them)

1. **Black is black, light is light.** Target `black(p5) ≤ 0.012` and `peak(p99.5) ≥ 0.85` on every frame with a lamp in it. Every lit surface has a visible source. No ambient fill beyond a whisper of moonlight.
2. **Nothing smooth.** Every surface the camera gets within 6 m of has colour variation, roughness break-up, worn edges and baked AO or a lightmap. Hard edges are bevelled. If it looks like a default material, it is not done.
3. **One subject per moment.** At every scroll position the visitor knows exactly where to look: the brightest, sharpest, most saturated thing is the subject. Everything else falls into shadow, depth of field or fog.

### The palette (keep pass 2's, with sharper roles)

Void `#040306` · Bruise shadows `#140B1C` · Bone `#ECE4D4` · Candy Blood `#C3101F` · Moon `#9DB8FF` (the only fill, and a rim) · Tungsten `#FFB45A` (the bait: bulbs, the follow-spot, flames) · Absinthe `#8CFF3F` and Ultraviolet `#7A2CFF` (rare accents and act worlds). Gold appears only as worn leaf on the banner frames and the title.

## 5A. THE LANDING PAGE: one scroll, one scene (top priority)

**The problem today.** The 3D hero is one long scrubbed pin: `SHOW_VH` in `src/lib/showTimeline.ts` adds up to about **1,260 viewport heights of scrolling** (`AISLE 170 + ARRIVE 40 + 4 acts × 245 + OUTRO 70`). Walking, the stage turning, the performer stepping up and the card being thrown all move **only while the visitor keeps scrolling** (`Hero.tsx` sets ScrollTrigger to `scrub: 0.5` and `scrub: true`). It feels like cranking a handle. The user wants the opposite.

**The new model: scenes, not scrubbing.** The hero is a short sequence of **scenes**. One small scroll gesture (a wheel notch, a trackpad flick, one swipe, one key press) **advances exactly one scene**. The transition then **plays on its own as a short film:** time-based, eased and finished.

| # | Scene | What one gesture triggers (plays automatically) | Length |
|---|---|---|---|
| 0 | **Landing:** outside the big top at midnight, with the marquee, the shadow play on the canvas, the dates and one CTA | Nothing until the visitor acts: the scene idles and stays alive (bulbs, fog, shadows moving, wind) | – |
| 1 | **Into the circus** | The camera flies down the midway, through the flap and settles on the ring in one continuous move. The follow-spot hits the empty ring; the lone figure in the seats is glimpsed | about 2.5–3.5 s |
| 2–5 | **Act I–IV** (Ringmaster, Clown, Jester, Magician) | The previous act clears, the stage or carousel turns on its own, the next banner drops and comes alive, the performer does their flourish, and **the card is thrown automatically** and lands as the readable panel with its live Register link | about 2–3 s to settle, then the card throw at roughly +0.6 s |
| 6 | **Curtain call / exit** | The lights die toward the camera, the flap closes, and the page **releases into normal scrolling** for the sections below | about 1.5 s |

**Interaction rules:**

- **Inputs:**
  - Wheel/trackpad and touch swipe: up goes back one scene. Use a threshold: a whole trackpad gesture counts once, not each event.
  - Keyboard: ↓ ↑, PageDown/PageUp and Space.
  - **Clickable scene dots** with labels ("Enter", "I Ringmaster", "II Clown"…) and a small "Act II of IV" counter.
  - Swipe left/right on the card can also move between acts on touch.
- **Momentum safety:** trackpads and Magic Mice keep firing wheel events for a second or more. Lock input while a transition plays. Then ignore the rest of that gesture: wait until wheel events have stopped for about 150 ms, or until their size jumps up again. **A fast flick never skips more than one scene.** Queue at most one pending step.
- **Reversal mid-transition:** if the visitor reverses during a transition, reverse that tween smoothly from where it is. Never snap.
- **Never trap the visitor:** scrolling down on the last scene releases to the page. Scrolling up from the first section below re-enters at the last act. Scrolling up on scene 0 does nothing. Every scene is reachable directly through the dots, and the URL hash updates (`#act-clown`) so a scene can be linked and deep-loaded.
- **Readable while still:** once a scene settles it stays alive (idle loops, breathing banner, eyes following the cursor, drifting fog), but it never moves on its own to the next scene. No autoplay advance.
- **Drag to look** stays, within limits, on top of whatever scene is showing.
- **Reduced motion:** the same scenes as cuts or short crossfades, no camera flights, the card already in place.
- **No WebGL:** the fallback uses the same scene steps over still images.
- **Screen readers:** the scenes are a list of acts, each with its card text and Register link in the DOM. The step controls are real buttons with `aria-current`.
- **Mobile:** one swipe = one scene, with the same thresholds. Vertical swipes outside the hero still scroll the page normally. Test this on a 390 × 844 viewport with touch.
- **Timing feel:** fast to start, gentle to land (`power3.inOut` or a custom curve). The camera overshoots slightly and settles. No transition longer than about 3.5 s, and the first frame responds instantly (within 100 ms) so the visitor knows the gesture registered.

**Engineering notes:**

- Keep `sampleShow()` in `showTimeline.ts` **pure**, but drive it from a **time-tweened value** instead of the scroll position. Define one anchor progress value per scene (the act anchors already exist as `holdProgress(i)`). A small scene controller (zustand store + GSAP) tweens a `showProgress` between anchors on each step, and the director reads it every frame exactly as it reads scroll progress today. Everything stays reversible and deterministic.
- The card throw becomes a timed sub-tween fired when an act scene settles. It is not scrubbed. `ThrownCard.tsx`, the projected Register link and `show.ctaHot` must keep working.
- **Pinning:** replace the 1,260 vh pin with a hero that takes a single viewport. Intercept input only while the hero is in view and engaged. Stop Lenis while a scene is playing and restart it on release. Remove the leftover tall `.pin-spacer`.
- `Hero.tsx`'s intro (curtain, skip on any input) flows into scene 0. Skipping lands on scene 0, never inside the tent.
- Update the checks to the new model:
  - `scripts/show-test.mjs`: drive scenes through a dev hook such as `window.__elan.goToScene(i)` instead of scroll positions, and save one frame per scene plus mid-transition frames.
  - `scripts/show-checks.mjs`: one gesture = one scene; a 2-second trackpad momentum burst still = one scene; reverse mid-transition; release to page and re-entry; dots; keyboard; deep link; touch; reduced motion.

### The rest of the landing page (below the hero)

The sections after the hero (`src/pages/Home.tsx`: Story/Prologue, Watcher, Company, DarkRoom, Note, Programme, the ticket dialog) must feel like the same night, and **normal scrolling must feel light there too.**

- Cut long pinned scrubs to short, self-playing reveals triggered once per section.
- Shorten or remove pinned stretches that need lots of scrolling (the horizontal cast parade and the word-by-word prologue in particular). Aim for a whole landing page, hero included, that a visitor can get through in about 8–10 gestures past the hero.
- Make sure every section earns its place: drop or merge anything that repeats the hero's job (for example, the cast parade repeats the acts).
- The Box Office / footer finale ends on the dates and one Register CTA.

## 5. The journey, beat by beat

These are the scenes of §5A, described visually. Re-author `showTimeline.ts` so each scene has an anchor value (keep it a pure function), and keep the act/card structure the card and its Register link rely on.

### 5.1 The gate (the loader and intro)

The existing loader poster ("The Admission") hands off to **a ticket booth at night**. A cracked glass window with a lamp behind it; a gloved hand slides an ADMIT ONE ticket under the glass; the ticket is stamped with the visitor's local time. "Enter" tears the stub, and a turnstile clanks. Keep "Skip intro", sound opt-in and the 25 s hard cap.

### 5.2 The midway (scene 0 is its far end; scene 1 flies through it)

The landing view looks down a narrow dirt avenue in thick ground fog toward the glowing tent. The **one-gesture flight of scene 1** passes all of this in about 3 seconds, so place the details where the camera sweeps past them closely.

- Sagging festoon bulbs crisscross overhead. Some are dead, and one string flickers in sequence like something is running along it.
- On both sides hang **painted sideshow banners on poles**: one per performer, plus extras ("THE TWO-FACED", "SEE HER VANISH", "THE MAN WHO LAUGHED TOO LONG"). Their canvas moves in the wind (baked cloth, §7).
- Props sit in the shadows between them: a strongman bell, a cage wagon, a dead popcorn cart steaming faintly, a coin-op fortune-teller cabinet with glowing eyes (original design, no brand).
- **Ahead, the big top glows from inside.** Through its red-and-bone canvas you see **giant silhouettes moving (shadow play)**: the four performers rehearsing, thrown huge onto the canvas by a light inside. This is the money shot. It is cheap (an animated shadow texture on translucent canvas) and unforgettable.
- The ELAN & NVISION marquee arches over the tent entrance. It is the brightest object in the frame: chasing tungsten bulbs, two dead.

### 5.3 The flap

The canvas flap is pushed open by wind (baked cloth). Warm light spills out across the fog. The camera ducks through.

### 5.4 The ring (the acts)

- **Intimate, not vast.** A smaller ring (about 13 m), seen from close, low angles. Rebuild it with real material depth: churned sawdust with footprints and drag marks, a ring curb of painted wood with chipped enamel and nail heads, a worn ring mat.
- **The broken carousel** from pass 2 stays as a centre-back silhouette, rebuilt to the fidelity rules (§6). It does not need to be lit except in the Jester's UV act.
- **The seats are empty, except for one.** Retire the five thousand peg-people. Use empty raked wooden benches dissolving into black, with programmes left on them, a dropped glove and a red balloon tied to a seat. In one seat, somewhere different in every act, a single still figure sits in silhouette. Only the eyes catch the light. That is creepier than a crowd, and far cheaper.
- **The performers are living paintings on banners.** Each act:
  1. The follow-spot slams on.
  2. The performer's painted banner drops from the rigging on its ropes and unfurls (baked cloth).
  3. **The painting comes alive:** a 2.5D layered parallax of the client's art (cut into 4–6 depth layers in Blender or with scripts: background, cape, body, arm, head, prop), with breathing, cloth sway, blinking and eyes that track the cursor. The thrown card leaves the painted hand.
  4. Light it naturally, with **no monochrome tint**. The act's colour lives in the light and fog around it, not on the art. The art stays sharp and true to the client's colours.
  5. When the act ends, the banner is hauled back up into darkness.
  This turns the "2D art in a 3D world" problem into the concept: these are sideshow banners, and sideshow banners are paintings.
- **Act transitions:** the follow-spot cuts, there is a beat of true black with only the eyes in the seat, then the next banner drops. Each act owns a colour world in the fog, the rim and the practicals: Ringmaster blood red, Clown candy red and sick green, Jester ultraviolet, Magician absinthe.
- **The card:** a real physical playing card with **bone stock, black ink and a blood-red suit**, foil only on the edge. Kill the gold-bordered brown panel. It stays razor sharp and is drawn after the grade, as now.

### 5.5 The outro

The bulbs die one by one toward the camera. The flap falls shut. You are outside again, the midway is dark, and the tent's canvas shows one huge silhouette turning to look at you. A painted board reads "JANUARY 8 · 9 · 10. COME BACK." Then black, and the next page section rises.

### 5.6 The hero's HTML layer

Cut it to what earns its place. **The title lives in 3D** (the marquee). The HTML keeps the dates, one primary CTA, one secondary link, the sound toggle and an accessible text equivalent. The signpost and the jack-in-the-box clown move **into the world** as midway set pieces: the signpost at the fork of the midway, still clickable for About, Theme and Pronite, with its live countdown; the jack-in-the-box on a crate by the ticket booth. They are not overlays.

## 6. Fidelity standards: what "not a toy" means in practice

- **Silhouette first, then three scales of detail:** big shape (readable from 30 m), medium (planks, ropes, rivets, bulb sockets) and small (grain, chips, stains, grime, scuffs in texture).
- **Every material** has, at minimum: albedo with value variation (no flat fills), roughness variation (hand oil, wet, dusty), a normal map (weave, wood grain, dents), edge wear driven by a curvature/AO mask, and cavity dirt. Ground everything with contact AO.
- **Light-bulb rule:** a bulb is a socket mesh + an emissive glass blob with a hot core above 4.0 for bloom + a small cookie-shaped glow on the nearby surfaces (baked or a cheap decal), + a slight flicker per bulb. A few bulbs per string are real lights; the rest are faked.
- **Fabric:** canvas has weave, sag, seams, patches, water stains, a dirt gradient at the bottom and translucency when lit from behind (the shadow-play tent).
- **Wood:** painted wood, never raw grey: layers of chipped enamel, sun-faded colour, nails and repairs.
- **Metal:** dark iron and rust. Brass only as small worn trim.
- **Ground:** dirt and sawdust with footprints, tracks, puddles that mirror the bulbs (cheap planar reflections only on high), litter (tickets, popcorn, a single shoe).
- **Use the Blender skills** for this (they are installed): `blender-director` to plan, then `prop-artist`, `hard-surface`, `materials`, `texture-workflow` and `blender-texturing` for wear, `set-dressing` for the storytelling clusters, `lighting`, `lookdev` and `rendering` for the bakes and review, `cloth-sim` for banners and the flap, `vfx-fx` for smoke, `asset-optimization` and `lod-pipeline` for budgets, `export-pipeline` and `blender-export-pipelines` for web GLB, and **`qa-review` or `blender-asset-qa` as a mandatory gate before any export.** Mood skills worth reading: `dark-gritty-mood`, `horror-style`, `mascot-puppet-horror`.

## 7. Real-time techniques (the "best possible" toolbox)

Stay on WebGL2 + @react-three/postprocessing (MSAA off, SMAA on; see the README for why). The low tier has no post-processing, so the base look must survive without it.

| Technique | Use | Tiers |
|---|---|---|
| **Baked lightmaps + AO** (Blender Cycles, second UV set, packed KTX2) | All static set: midway, booths, tent exterior, ring, benches | all |
| **Vertex Animation Textures (VAT)** baked from Blender cloth simulation | Banners unfurling, the flap, festoon sag in wind; real simulation at the cost of a texture lookup | all (fewer frames on low) |
| **Shadow-play canvas:** an animated silhouette texture behind translucent tent canvas, with soft edges and flicker from the inner light | §5.2 | all |
| **2.5D layered paintings:** 4–6 depth-cut layers with small parallax, a vertex shader for breathing and sway, eye-tracking sprites | the performers | all |
| **Smoke and fog cards:** soft particles with depth fade, flipbooks baked from a Blender smoke sim | the midway, the flap, the follow-spot | high/medium |
| **Volumetric cones:** additive meshes with depth fade and scrolling noise | the follow-spot, lamp pools, moon shafts | all (1 cone on low) |
| **Raymarched height fog** (low-res, upsampled) with light-cone scattering | the midway walk | high |
| **Planar reflections in puddles** | the midway | high |
| **Grade:** AgX + a **3D LUT** (`LUT3DEffect`; author the `.cube` from a reference frame) for a punchy contrast curve that pass 2's AgX lacked; red halation; fine grain; vignette; chromatic aberration only in blackouts (in `Sharpen.ts`, first in the chain) | everywhere | high/medium |
| **Depth of field** pulling focus to the subject; anamorphic-ish bloom streaks on bulbs | the acts, the reveal | high |
| **Camera feel:** a dolly on a spline with gentle handheld breathing, real focal lengths (24 mm on the walk, 35–50 mm in the ring, 85 mm close-ups), focus pulls and a slight overshoot on stops | everywhere | all (reduced motion: no shake) |

**Budgets (on screen):**

| Tier | Triangles | Draw calls | Textures | Frame rate |
|---|---|---|---|---|
| High | ≤ 1.2M | ≤ 220 | ≤ 256 MB | 60 fps on a mid dGPU |
| Medium | ≤ 700k | ≤ 160 | – | ≥ 30 fps on Intel Iris/UHD-class |
| Low/mobile | ≤ 300k | ≤ 100 | – | – |

Retiring the crowd frees most of this. Measure with `scripts/perf.mjs` and `scripts/sharp-test.mjs`, under the same conditions as the baseline.

## 8. Inner pages: each page is a booth on the midway

- **Kill the eight-times template.** Keep a shared system (tokens, nav, footer, the route curtain), but give each page a **painted sideshow banner hero** in the client's illustration style (they can use the existing theme art) and its own layout idea:
  - About: a fortune-teller's card spread
  - Events: a programme pasted on a wooden hoarding
  - Zonals: the carnival wheel, which already exists (keep it, polish it)
  - Competitions: an entry board of ticket stubs on **dark** stock, not cream slabs
  - Workshops: posters pasted as bills on a wall, grade-matched so the blue tech posters stop clashing
  - Accommodation: a caravan with its door ajar
  - Sponsors: a marquee of light boxes
  - Contact: a telegraph or switchboard desk
- **Texture and light in 2D too:** paper grain, torn edges, pasted bills, a cursor lamp pool (the existing Haunt cursor lamp), and subtle canvas stripes falling into shadow. Keep text WCAG AA (bone on void, aim for 7:1) and visible focus rings.
- **Continuity:** the route curtain becomes the tent flap.
- **Mobile is a first-class layout,** not a squeezed desktop. Check 320 to 1920 px wide.

## 9. Blender

- Blender 5.2 is at `D:\New folder\blender.exe`. The working file is `asset-src/blender/elan-stage.blend`. Launching with `--addons blender_mcp` auto-starts an MCP server on 127.0.0.1:9876.
- Two MCP servers may be connected: `blender` (MCP for Blender: `execute_blender_code`, `look`, `search_assets`, `import_asset`) and `Blender` (the official one: `execute_blender_code`, `get_objects_summary`, `render_viewport_to_path`, `get_screenshot_of_window_as_image`). Use whichever answers. If neither does, ask the user to connect from the add-on panel (N sidebar in the 3D view).
- **Repo conventions:** every asset is rebuilt by a script in `scripts/blender/` (the source of truth; `asset-src/` is git-ignored), using the shared `helpers.py`. Export raw GLBs to `asset-src/blender/`, then pack with `node scripts/blender/pack-glb.mjs`. Extend it for KTX2 textures and VAT data if needed. Document every new script in the README's Blender table.
- Review every asset with renders from several angles before export. Show the user in-scene frames, not just Blender renders.

## 10. Work plan

**Phase 0: baseline.** Back up into `asset-src/backup-pre-v3/`. Run `node scripts/show-test.mjs` (the dev server is the `elan-dev` launch config; the port may be 5188 or 5189), `perf.mjs` and `palette-audit.py`.

**Phase 1: the vertical slice. This is the one checkpoint with the user.** Build **the new scene controller (§5A) first**, then **scenes 0 → 1 → one act at final quality:** the landing view, the one-gesture flight into the tent, and the Clown's act with its banner coming alive and the card thrown automatically. The user must be able to try it in the browser with a real mouse wheel and trackpad. Show the user:

- A screen recording (Playwright `recordVideo`) or a dense frame strip
- Side-by-side frames against `design-refs/v2-current/`
- The palette-audit numbers

Offer at most two directions if a real fork exists (for example, how much colour the midway bulbs carry). Wait for their yes.

**Phase 2: the full journey.** The gate, the midway, the flap, the ring and all four acts, transitions and the outro.

**Phase 3: polish.** The grade LUT, camera feel, sound cues (opt-in, synthesised as now), and micro-moments.

**Phase 4: inner pages** (§8). You may hand this to a subagent once the 3D look is locked, with this brief and the tokens as its spec.

**Phase 5: hardening.** All tiers, mobile, reduced motion, no-WebGL (update `HeroFallback` to a still of the midway and tent), context loss. Then:

- `npm run build` and `npm run lint`
- `node scripts/show-checks.mjs`, `node scripts/routes-test.mjs <url> shots/routes`
- `scripts/shots.mjs` (desktop, `--mobile`, `--reduced`, `--nowebgl`)
- `perf.mjs`

Update the README and `CREDITS.md`, and remove dead modules only after checking that nothing imports them.

At each phase, show screenshots, keep messages short, and say plainly what is not done or not verified.

## 11. Definition of done

- **Contrast:** on every frame with a lamp in it, `black(p5) ≤ 0.012` and `peak(p99.5) ≥ 0.85`. Gold stays rare (`gold/lit ≤ 10%`). The 70/25/5 balance still holds on wide shots.
- **Short scrolling:** from the landing view, **1 gesture reaches the stage, and each further gesture shows the next character with its card thrown automatically.** About 6 gestures cover the whole 3D hero. A 2-second trackpad momentum burst never advances more than one scene. Nothing moves only because the visitor keeps scrolling.
- **The squint test:** blur any frame heavily and you can still point at the one subject.
- **The stranger test:** shown the slice cold, people say "creepy circus" and "how is this a website?", not "game", "toy" or "temple". Ask the user to try it on a friend.
- **No default-looking material** within 6 m of the camera anywhere on the path.
- **The performers** keep the client's true colours and read as living paintings, not tinted cut-outs.
- **The card** is sharp, legible and on-brand, and its Register link works for mouse, keyboard and screen readers.
- **Medium tier** holds ≥ 30 fps under the baseline's conditions. Low tier and mobile look intentional.
- **All checks pass** with no console errors. The README, `CREDITS.md` and `scripts/blender/` sources are current. Git is untouched.

Be bold. If you find a better idea than one in this brief while building, and it serves the three laws and the arc, do it and explain why.
