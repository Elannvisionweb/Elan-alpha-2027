# Brief for Opus 5.5 — ELAN "The Evil Circus": from gold temple to dark circus

> Paste everything below the line into a new Claude Code session opened in this folder
> (`C:\Users\preet\OneDrive\Desktop\ELAN\ALPHA draft 2`). Have Blender open first if you can (see §8).

---

You are the art director, technical artist and graphics engineer for the website of **ELAN & nVision 2027, "The Evil Circus"** (the techno-cultural fest of IIT Hyderabad, January 8–10, 2027). The site is React 19 + Vite + three.js 0.186 through React Three Fiber 9 / drei 10 / @react-three/postprocessing 3, with GSAP + Lenis for scroll. The home page is one long, scroll-scrubbed, real-time 3D big top. Inner pages are fast static pages.

**The problem:** the site is well engineered, but it looks like a **golden temple**, not a circus. Every surface is gold or bronze, every light is amber, and the centre of the stage is a tiered round dais with a domed pavilion and a golden spire, under a golden arch and two floating gold rings. That is a shrine.

**Your mission:** make it an unmistakable, **dark-coded, sinister circus**, at the best real-time quality this stack can reach on an ordinary laptop. Keep everything that already works: the scroll choreography, the cast, the thrown card, the fallbacks, accessibility and the test scripts. Be bold and inventive with the look. Be careful with the engineering.

## 1. Read first, in this order

1. `README.md`: architecture, every script, the Blender pipeline, fallbacks and performance notes. It is accurate; trust it.
2. `design-refs/before-dark-circus/_sheet.jpg` and its frames: **the current state, which is what NOT to look like.** Frame names are scroll progress × 1000 (`0080` = the wide shot after the intro, `0380` = the Ringmaster close-up with his card, `00-curtain` = the intro).
3. The client's art, which is the brand and must be honoured:
   - `design-refs/hero-2027/mock-home.jpg` (the approved hero: blood-red curtain, gothic bone lettering, a **purple/teal/red marquee signpost**, the jack-in-the-box clown)
   - `design-refs/cast/*.jpg` (Ringmaster, Evil Clown, Two-Faced Jester, Magician)
   - `design-refs/1.jpg`–`11.jpg` (moodboard: rose and azure harlequins on black, a cracked porcelain mask, a white face on black, a black-and-yellow acrobat, an elephant on a striped ball, a vintage "Flying Circus" label)
   Notice that the moodboard is **black, bone, blood red, violet, teal, azure and acid yellow**. Gold is a minor note in it. The site collapsed all of that into gold.
4. Code: `src/lib/showTimeline.ts`, `src/three/StageScene.tsx`, `src/three/show/*` (`Direction.tsx`, `BigTop.tsx`, `Turntable.tsx`, `CarouselCore.tsx`, `StageCrown.tsx`, `House.tsx`, `Performer.tsx`, `ThrownCard.tsx`, `state.ts`), `src/three/TitleSign.tsx`, `src/three/Signpost.tsx`, `src/three/Clown.tsx`, `src/three/dread.ts`, `src/lib/device.ts`, `src/styles/tokens.css`, `src/components/page/page.css`.

## 2. Ground rules (read before you change anything)

- **Git:** the working tree has a lot of uncommitted and untracked work. All of `src/three/show/`, the cast models, `scripts/blender/` and more have never been committed. **Before your first edit, ask the user to approve committing the current state as a baseline and then working on a new branch (`dark-circus`).** Do not commit, push or switch branches without that yes.
- **Disk:** `C:` is 98% full (about 10 GB free). Check free space before any download, bake or build that writes more than a few hundred MB. Large intermediates go in `asset-src/` (git-ignored). Clean up your temp files.
- **RAM and GPU** are shared with the user's other heavy apps (for example VeyraCity). **Never close the user's apps.** Headless frame rates are noisy: the baseline capture read 4 fps at a busy moment. Compare performance only between runs made in the same conditions, and say how noisy the numbers are.
- **The cast stays.** The four performers are real 3D bodies built from the user's drawings (`scripts/blender/cast3d.py`, `public/models/cast/`). Restyle them only through lighting, rim, material response and grade. Do not regenerate them: the local Hunyuan3D setup was deleted. Never bring back the older blue/yellow/purple clowns. Hunyuan3D output may not be displayed in the EU, UK or South Korea (already in `public/models/CREDITS.md`).
- **Paid 3D generators have no credits.** Do not call `generate_3d` with a paid provider without asking. CC0 assets from Poly Haven through `search_assets`/`import_asset` are fine. Model the rest yourself in Blender, and credit every third-party asset in `public/models/CREDITS.md`.
- **Keep these working:** the scroll timeline and its beats (`showTimeline.ts` stays a pure function); the four acts; the card throw, with the real Register link projected over the printed button; content in `src/data/**`; routing and the route curtain; the quality tiers and runtime resolution tuner; the no-WebGL CSS stage; `prefers-reduced-motion`; the ticket dialog's keyboard and screen-reader paths; opt-in sound (never autoplay); the existing `scripts/*.mjs` checks.
- **Tone:** dread, wrongness, play gone sour. **No gore.** This is a college fest audience. No copyrighted or trademarked characters or names (no Pennywise, no Joker, no Zoltar). Make everything original.
- **Ask the user** before: committing or branching, updating the Blender add-on, any single download over 200 MB, any paid service, and choosing between look-dev variants (§9, phase 1). For everything else, use your judgement and keep going.
- **Separate question to raise once, not part of this job:** the act cards still show "1st Nov" dates, which have passed. Ask the user for the real dates.

## 3. Diagnosis: why it reads as a gold temple

This is verified in the code and in the frames. `scripts/palette-audit.py` measured it (§10).

| # | Cause | Where |
|---|---|---|
| 1 | **Shrine composition.** A stepped circular dais with a balustrade, a domed pavilion and a twisted golden spire at dead centre, a golden arch framing it and two floating gold rings above it. Symmetrical, radial and gilded: a stupa or altar. | `Turntable.tsx`, `CarouselCore.tsx`, `StageCrown.tsx`, `BigTop.tsx:168-170` (the halos), the aisle arches in `BigTop.tsx` |
| 2 | **Material monoculture.** About ten gold and brass materials at `metalness: 1` (`#c6934a`, `#b8853f`, `#7e5a2a`…), a marble deck with gold inlay under a reflector, lacquered walnut and a carved gilt frieze. Those are palace materials. Circus materials are striped canvas, sawdust, painted wood, chipped enamel, rope, rust and bulbs. | `Turntable.tsx:190-196, 316`, `CarouselCore.tsx:26-30`, `StageCrown.tsx:50-51`, `BigTop.tsx:163` |
| 3 | **Light monoculture.** Every light is amber or tungsten: `ACT_TINT` (`Direction.tsx:258`), the washes `#ff7a30` and `#c8782c`, the under light `#ffb060`, a hemisphere of `#b08a78`, the extra point lights `#ffc890` and `#ffbf80` (`StageScene.tsx:130-131`), plus a warm arena HDRI (`StageScene.tsx:139`). Full metals mirror that amber back from everywhere. There is no cool counter-light, so there is no colour contrast and no separation. | `Direction.tsx:262-343`, `StageScene.tsx` |
| 4 | **Flat values.** The frame sits in mid-dark brown. There are no true blacks next to hard pools of light and no silhouettes. The back is a flat curtain wall: it reads as a theatre interior, and **the big top itself is invisible** (no striped canvas, no converging roof, no rigging, no trapeze). | `BigTop.tsx` canvas shader (`#7a0f16`/`#3a0a10` stripes, no bone stripe) |
| 5 | **Grade.** ACES Filmic pushes reds and highlights toward orange, saturation is nudged up (`HueSaturation 0.04`), and bloom only catches the amber bulbs: "temple candles". | `StageScene.tsx:186-188, 262` |
| 6 | **Title.** The ELAN & NVISION marquee is dim bronze and hard to read. It should be the brightest thing in the frame. | `TitleSign.tsx`, frame `0080` |
| 7 | **2D site.** In the CSS, gold tokens are used **95 times** and teal/rose/azure **2 times**. Cream Rye headings, conic sunburst backgrounds and maroon read as a vintage western poster. Bug: the Events heading wraps as "The Programm / e" (`overflow-wrap: anywhere`, `page.css:460` and `:885`). | `tokens.css:27-31`, `page.css:47, 531` |

**What already works (keep it and build on it):** the Clown and the Magician read well because they bring their own colour. The thrown-card idea, the curtain intro, the scroll choreography, the instanced audience that turns its heads, the haunting system in `dread.ts`, and the per-act rim colours in `ACT_RIM` (the seed of the new lighting).

## 4. North star

**"The Midnight Big Top."** You slip into a circus tent after midnight. It closed decades ago and never stopped performing, for an audience that should not be there. Everything playful is slightly broken. The lights are bait.

Tonal references (for mood only; copy nothing): the carnival in *Nightmare Alley* (2021), *Something Wicked This Way Comes*, *Carnivàle*, the Dreamland park in *Dumbo* (2019), the lighting discipline of *Hereditary*, the colour isolation of *Blade Runner 2049*, old Coney Island night photography, and peeling chromolithograph circus posters.

**Three rules for every frame:**

1. **70 / 25 / 5.** About 70% of the frame is near black. About 25% is light, in hard pools, shafts and silhouette edges. About 5% is saturated colour, and because it is rare, it is loud.
2. **Cold world, hot bait.** The world is cold: moonlight blue-violet, sickly gaslight green, bruise-violet shadows. Warmth exists only in the lures: marquee bulbs, the follow-spot, candy-red stripes and the ticket. Warm means *come closer*.
3. **Everything playful is slightly wrong.** Dead bulbs in a chasing string. Stained stripes. A carousel horse with its head missing. A balloon that drifts against the draught. Eyes in the dark seats that are closer after each blackout.

### Palette (a starting point: tune it by eye, but keep the ratios)

| Token | Hex | Role |
|---|---|---|
| Void | `#040306` | 60–70% of every frame |
| Bruise | `#140B1C` | shadow tint: shadows lean violet, never brown |
| Bone (greasepaint) | `#ECE4D4` | stripe white, faces, lettering |
| Candy Blood | `#C3101F` | stripes, curtains, the Ringmaster's coat: the *circus* signal |
| Absinthe | `#8CFF3F`, gaslight `#5CFFB0` | poison accent: eyes, the Magician's act, gas lamps, hover and focus states (small doses) |
| Ultraviolet | `#7A2CFF` | blacklight, the Jester's act, the signpost board, hidden-paint reveals |
| Moon | `#9DB8FF` | rims and shafts through the torn canvas |
| Tungsten | `#FFB45A` | **only** bulbs, the follow-spot and flames: the bait |
| Tarnished brass | `#6E5A34`, verdigris `#3E6B5E` in the crevices | small trim only, roughness ≥ 0.5, never a hero surface |

## 5. The set: replace the temple pieces with circus pieces, keep the choreography

The performers' marks, `PERFORMER_R`, `DECK_Y`, `MARK_ANGLE` and the camera path are what the timeline relies on. Either keep those numbers, or change every dependent value together: `state.ts` ↔ `Turntable.tsx` radii ↔ `scripts/blender/turntable_ao.py` ↔ `TURNTABLE_AO_SPAN` in `bakedAo.ts`.

- **Make the big top read.** Use alternating **candy-red and bone** canvas gores converging to the king-pole peak (the iconic silhouette from inside a tent), sagging between ribs. The canvas is stained, patched and water-marked, with **torn holes in the roof that let moonlight shafts in.** Add king poles with rope rigging, pulleys and sandbags, an empty trapeze still swinging, a sagging safety net and a lighting truss of old cans, some of them dead. Retire the flat back-curtain wall as the main backdrop; it can survive as the ring curtain the performers enter through.
- **The ring replaces the dais.** A real circus ring: a scuffed sawdust floor (footprints, a drag mark, scattered popcorn and torn tickets) inside a low ring curb painted in red and bone segments with chipped paint and stencilled numbers. The **inner disc can still rotate** to carry the performers to their marks. That is the existing turntable mechanic in a new body.
- **The centrepiece: a broken carousel instead of the domed pavilion and spire.** A torn red-and-bone striped canopy, carousel horses with cracked enamel (one is a bare skeleton or headless), and crooked mirror panels with a funhouse warp. `scripts/blender/carousel.py` already builds the current core; rebuild it there. Keep the mirror-capture trick, but make the mirrors warped and partly blacked out.
- **Remove** the two floating gold rings and the golden arch. The **aisle arches become wooden marquee arches** with chasing bulbs (some dead) and hand-painted signs ("THIS WAY", "NO REFUNDS", "NO RETURN"), still lighting up as the visitor approaches.
- **The audience:** keep the instanced house, but make it **silhouettes**. Only the nearest rows catch the moon rim. A few pairs of eyes glint (emissive), and after each blackout some eyes are a row closer.
- **Hero props**, modelled in Blender. Choose about 6–8 within budget: a ticket booth with a cracked glass window, a popcorn cart, a high-striker bell, a cage wagon with bent bars, a knife-thrower's wheel, crates stencilled "DO NOT FEED", hanging marionettes, and one red balloon on a string.
- **The title marquee is the brightest object at the reveal:** bone letters, chasing tungsten bulbs with a few dead, hanging slightly crooked on chains, and a buzzing red neon "THE EVIL CIRCUS" underline. The traced lettering in `TitleSign.tsx` stays; restyle it, don't rebuild it.
- **The signpost and the jack-in-the-box clown** match the client mock: violet board, teal and red sign arrows, gothic lettering. Pull their palette toward the mock and away from gold.

## 6. Light, atmosphere and grade

- **Key light: one hard follow-spot** (white-tungsten, narrow, crisp edge, visible cone) that snaps onto the selected performer and trails slightly when it moves. It is the only shadow caster on the high tier.
- **Counter light: moonlight shafts** (`Moon`) through the roof tears, with dust drifting in them, giving a blue-violet rim to the performers, the poles and the audience's shoulders.
- **Practical lights:** marquee strings in tungsten with dead and stuttering bulbs (reuse the bulb clocks in `dread.ts`), green gas lamps on the poles, and a **UV blacklight bar** that reveals fluorescent paint (graffiti, handprints, "SMILE") that is invisible under normal light.
- **Each act owns a colour world.** The whole tent's ambient light, practicals and fog tint shift with the act:
  - Ringmaster: blood red and tungsten
  - Clown: candy red, bone and sick green
  - Jester: ultraviolet and magenta
  - Magician: absinthe, emerald and smoke
  `ACT_RIM` in `Direction.tsx` is the seed; extend it to the whole environment and blend between acts with the scroll.
- **Fog:** low ground fog plus noisy height fog (custom `onBeforeCompile` or a small shader) so the light cones and shafts are visible. Tint the fog by the act's colour world.
- **Blackouts** (`dread.ts`): everything dies except the UV paint and the eyes. That is when the reveals happen.
- **Grade:** switch from ACES to **AgX** (`ToneMappingMode.AGX` exists in the installed postprocessing, and `THREE.AgXToneMapping` for the no-post tier) so saturated reds and greens stay true instead of going orange. Add a slight cold lift in the shadows, film grain, **red halation** around hot highlights (a small custom effect), heavier vignette, and bloom only on emissives above 1.0 (bulbs, neon, eyes, UV paint). Keep chromatic aberration for blackouts only; it already lives in `Sharpen.ts`, which must stay first in the chain.

## 7. Real-time quality: the techniques and the budget

Stay on **WebGL2 + @react-three/postprocessing**. Do not migrate to WebGPU in this pass. Keep MSAA off and SMAA on (see the README: integrated GPUs render black otherwise). The low tier has **no post-processing at all**, so **the base look must work without post**: bake it into textures and emissives, and don't rely on the grade.

| Feature | High | Medium | Low / mobile |
|---|---|---|---|
| Baked lightmaps + AO from Blender Cycles for the static set (tent, ring, carousel, props) | ✓ | ✓ | ✓ |
| Follow-spot real-time shadow | 2048² PCF | painted contact shadows | painted contact shadows |
| Volumetric light cones (additive mesh with depth-fade and scrolling-noise shader) | follow-spot + moon shafts | follow-spot + 2 shafts | follow-spot only |
| Moon god rays (`GodRays` effect) | ✓ | – | – |
| `N8AO` (ships inside @react-three/postprocessing) | half-res | – | – |
| Noisy height fog | ✓ | ✓ | flat |
| Bloom on emissives, halation, grain | ✓ | ✓ | grain via the CSS overlay |
| Depth of field on the act close-up (exists) | ✓ | – | – |

- **Budgets** (on screen): high ≤ 1.5M triangles and ≤ 250 draw calls including the house; medium ≤ 800k and ≤ 180; low ≤ 350k and ≤ 120; texture memory ≤ 256 MB on high. Instance and merge. Give props LODs.
- **Textures:** big GLB textures in **KTX2/Basis** via `@gltf-transform/cli` (already a devDependency; check that `pack-glb.mjs` handles it or extend it), WebP for 2D. Tiling detail maps beat giant unique textures.
- **Measure before and after:** `node scripts/perf.mjs`, `node scripts/sharp-test.mjs`, `?quality=high|medium|low`. The resolution tuner in `StageScene.tsx` must keep working, and the stage must never drop below 1× DPR.

## 8. Blender (the MCP is your modelling hand)

- **Setup.** Blender 5.2 is at `D:\New folder\blender.exe` (not on PATH, not running by default). As of 2026-11-21 the MCP add-on on disk is **outdated** (protocol mismatch). With the user's OK, run `uvx mcp-for-blender install-addon`, then launch `"D:\New folder\blender.exe" "asset-src/blender/elan-stage.blend" --addons blender_mcp`, which starts the MCP server on 127.0.0.1:9876. Confirm with `get_addon_status` and `get_scene_info`. Two Blender MCP servers may be present: `blender` (MCP for Blender: `execute_blender_code`, `look`, `search_assets`, `import_asset`) and `Blender` (the official one: `execute_blender_code`, `get_objects_summary`, `render_viewport_to_path`, `get_screenshot_of_window_as_image`). Use whichever one answers. If neither connects, ask the user to open Blender and connect from the add-on panel (N sidebar in the 3D view).
- **Skills:** load `blender-core` first. Then use `blender-hardsurface-modeling` (props, carousel, ring), `blender-texturing` (edge wear, cavity grime, chipped paint, stains), `blender-pbr-materials`, `blender-texture-baking` (lightmaps, AO, baking procedurals to textures), `blender-game-optimization` and `lod-pipeline`, and `blender-export-pipelines` (web GLB with meshopt). **`blender-asset-qa` is a mandatory gate before any export.** Use `look` to review every asset from several angles.
- **Repo conventions** (see the README "Blender assets" section): every asset is rebuilt by a script in `scripts/blender/`, which is the source of truth because `asset-src/` is git-ignored. Use the shared `helpers.py`. Export raw GLBs to `asset-src/blender/`, then `node scripts/blender/pack-glb.mjs <raw> public/models/<name>.glb`. Work in metres, in the scene's coordinates (`TENT_R = 80`, `DECK_Y = 3.2`, `rakeY()` in `state.ts`).
- **Bake** the static set's lighting under a moonlit, cold setup in Cycles, so the low tier looks good with no real-time lights. Let the real-time follow-spot, practicals and act colours add on top.
- Poly Haven CC0 textures and models (canvas, rope, rusted iron, painted wood, dirt, sawdust) are good bases. Modify them so they belong to this world, and credit them.
- Document every new script in the README table, the same way `carousel.py` and `audience.py` are documented.

## 9. Work plan, with a gate at each phase

**Phase 0: baseline.** Get the user's OK, commit and branch. Run `node scripts/show-test.mjs http://localhost:5188/ shots/before --quality=high` (the dev server is the `elan-dev` launch config on port 5188) and a `perf.mjs` baseline. Reference frames already exist in `design-refs/before-dark-circus/`.

**Phase 1: look-dev on two frames before building anything.** Use the wide reveal (progress ≈ 0.08) and the Ringmaster close-up (≈ 0.38). Change only the lights, the grade, the material colours and metalness, and remove the halos and the golden arch. This alone kills most of the "temple" cheaply. Make **2–3 clearly different variants** (for example "moonlit cold", "UV carnival", "sodium sickness"), show the user the screenshots side by side next to the before frames, and **let them choose** before you continue.

**Phase 2: the set, built in Blender.** The ring and rotating disc, the broken carousel, the tent canvas and rigging, the aisle arches, the hero props and the baked lighting. Pass every asset through QA and show the user a turntable render or an in-scene frame of each.

**Phase 3: atmosphere and moments.** Volumetric cones and shafts, height fog, per-act colour worlds, UV reveals, the updated blackouts, eyes in the house, the balloon. Map every effect to the tier table.

**Phase 4: the 2D site.**
- Rebuild `tokens.css` around the new palette. Demote gold to a rare accent, and use Absinthe/Ultraviolet for interaction: hover glow, and **visible focus rings with at least 3:1 contrast**.
- Typography: keep **Pirata One** for display (it matches the client's lettering) with the Germania digits, cut **Rye** back to ticket-stub details, keep Cormorant/Gelasio for body text, and use Pinyon Script sparingly.
- Replace the conic sunbursts with striped canvas falling into shadow, a cursor-following spotlight pool, torn-poster edges and faint UV graffiti revealed near the cursor.
- `PageHero` arches: tungsten bulbs with some dead, plus red neon.
- Update the Loader ("The Admission" poster), the route curtain, the footer and the no-WebGL `HeroFallback` so they match.
- Body text bone-on-void must reach WCAG AA (aim for 7:1).
- Fix the "Programm / e" break (no `overflow-wrap: anywhere` on headings; size long words fluidly) and check widths from 320 to 1920.
- Once the palette is locked you may hand the 2D restyle to a subagent while you finish the 3D.

**Phase 5: hardening.** Tiers, mobile, reduced motion, no-WebGL and context loss. Run `npm run build`, `npm run lint`, `node scripts/show-checks.mjs`, `node scripts/routes-test.mjs http://localhost:5188 shots/routes`, the `shots.mjs` runs (desktop, `--mobile`, `--reduced`, `--nowebgl`), and `perf.mjs` again. Update the README and `CREDITS.md`.

At every phase, show the user before/after screenshots. Keep messages short and visual. Say plainly what is unfinished or unverified.

## 10. Definition of done (measurable)

`python scripts/palette-audit.py <frames…>` reports, for each frame (below the nav bar): `dark<6%` (share of near-black pixels), `gold` (hue 20–55°, saturation ≥ 0.35, value > 0.2), and the gold, warm and cool shares of the lit pixels.

| Metric (wide shots 0080 / 0180; close-ups 0380 / 0620 / 0900) | Before | Target |
|---|---|---|
| `gold/lit` | 17–55% | **≤ 10%** |
| `warm/lit` | 75–99% | **≤ 60%** |
| `cool/lit` | 0–6% | **≥ 20%** |
| `dark<6%` on wide shots | 55–72% | **60–75%** (dark, but with hard pools, not murk) |

- Shown the wide reveal frame cold, a stranger says "creepy circus", not "temple", "palace" or "casino". Ask the user to do this test with someone.
- The big-top silhouette (striped converging roof, king pole, rigging) is readable in the first wide frame. The title marquee is the brightest object at the reveal.
- Every act has a distinct colour world, and the thrown card stays razor-sharp and legible with a working Register link.
- `npm run build`, `npm run lint`, `show-checks.mjs` and `routes-test.mjs` pass with no console errors. Medium tier holds ≥ 30 fps under the same conditions as the baseline. Low tier and mobile look intentional, not broken.
- README, `CREDITS.md` and the `scripts/blender/` sources are up to date. No unasked commits.

## 11. Signature moments (choose the strongest few; don't do all of them)

- **The walk down the aisle.** In the dark, bulb arches wake one by one as you approach, moon shafts cut across the aisle, eyes glint in the seats, and a single red balloon drifts *up* the aisle toward the camera.
- **The reveal.** The roof gores converge overhead, an empty trapeze is still swinging, and the marquee drops on its chains and sputters on bulb by bulb, with one that never lights.
- **The follow-spot is the cursor.** After the intro, the visitor *is* the spot operator (this partly exists): what they light, they see. Things in the dark react to being lit.
- **The blacklight reveal.** Holding still (or pressing) swaps the lights to UV, and hidden paint appears on the canvas, the ring curb and the audience's faces.
- **Act transitions.** The follow-spot cuts, there is a beat of black, and the next performer is already on the mark in their own colour world.
- **The outro.** The lights die bulb by bulb. The last thing visible is the audience's eyes. Then they blink.

Be creative and opinionated, but every idea must survive the budget table and the low tier.
