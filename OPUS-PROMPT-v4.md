# ELAN & nVision 2027 · "The Evil Circus" · Pass 4: **New Night** (new colour world, rebuilt circus)

You are the creative director, technical artist and graphics engineer for the home page of **ELAN & nVision 2027, "The Evil Circus"** (the techno-cultural fest of IIT Hyderabad, January 8–10, 2027). The stack is React 19 + Vite 8, three.js 0.186 through React Three Fiber 9 / drei 10 / @react-three/postprocessing 3, GSAP + Lenis, zustand. The home page is a real-time 3D circus driven by a scene controller: one gesture plays one scene. The inner pages are static.

**Ground rules for this pass**

- **Do not `git commit`, `git push` or create branches.** Leave every change uncommitted so the user can review the diff. Run `git status` first and write down which files were already modified (there is uncommitted card work from an earlier session tonight: `cardArt.ts`, `ThrownCard.tsx`, `Direction.tsx`, `scenes.ts`, `showTimeline.ts`). Build on that work; don't revert it blindly.
- Only one agent edits this folder at a time. If you see files changing under you, stop and say so.
- Keep the dev server running (`npm run dev`) the whole time, and verify every visual claim with a screenshot you have actually looked at.

---

## 1. Where we are

This is the fourth pass. Pass 1 was a golden temple. Pass 2 (`OPUS-PROMPT-dark-circus.md`) killed the gold. Pass 3 (`OPUS-PROMPT-v3-midnight-midway.md`) built the scene controller, the midway, painted banners and the thrown card. Read both briefs: what they asked for still stands unless this one overrides it.

**The user's verdict on pass 3: the whole front end and the whole circus "don't look that good."** They called out specifically:

1. the whole animation,
2. **the curtain opening**,
3. **the circus stage**,
4. **the characters**,
5. **the audience**,
6. the card-throwing animation and the card itself,
7. **the characters stay 2D.** The 3D bodies were rejected; the cast are the client's paintings, cut into layers and brought to life with parallax (§5.5).
8. **the colours.** They want to **move away from red, yellow and gold**. Dark violet was their example, *along with other colours*; it is not the only answer (§3). This overrides the "candy blood + tungsten" palette of pass 2/3 (§3).

The job is not more features. It's **fidelity, composition, contrast, timing and a new colour world**, applied to every frame from the loader to the last act.

## 2. Read before touching anything

Look at the images first. They show the problems faster than code does.

| What | Where |
| --- | --- |
| The whole journey, desktop | `shots/v3-desk/01-loader.png` … `10-scroll-11.png`, `shots/gate.png` |
| The landing flight and two acts, timed | `shots/slice/_strip.jpg` (and `slice.webm`) |
| The card throw, frame by frame | `shots/card1/sheet.jpg`, `shots/card2/sheet.jpg`, `shots/card2/0326.png`, `shots/card3m/sheet.jpg` (mobile) |
| All four acts with cards | `shots/relief/acts.jpg` |
| Client art (honour it) | `design-refs/hero-2027/*` (mock-home.jpg, signpost, clown, logo), `design-refs/cast/*.jpg` |
| Moodboard | `design-refs/1.jpg` … `11.jpg` |

Then the code: `src/lib/scenes.ts`, `src/lib/showTimeline.ts`, `src/components/Hero.tsx` + `hero.css`, `src/components/Loader.tsx` + `loader.css` + `gate.css`, `src/three/StageScene.tsx`, `src/three/look.ts`, `src/three/Curtains.tsx`, `src/three/show/*` (especially `Direction.tsx`, `Outside.tsx`, `BigTop.tsx`, `tentArt.ts`, `Turntable.tsx`, `ringArt.ts`, `CarouselCore.tsx`, `House.tsx`, `PaintedBanner.tsx`, `ThrownCard.tsx`, `cardArt.ts`, `Atmosphere.tsx`, `Moments.tsx`), `src/styles/tokens.css`, `src/styles/base.css`, `src/components/page/*`, `README.md`.

## 3. Colour: explore, then let the user choose

The user wants to **move away from red, yellow and gold** as the circus's main colours. They suggested **dark violet as an example, not as the answer.** Violet can be part of it, alongside other colours. So this pass starts by **building several complete colour directions, showing them side by side on the same frames, and letting the user pick one or ask for a mix.** Don't commit to a palette before that.

### 3.1 Make colour switchable first

Before any look-dev, make every colour in the project come from **named roles**, so a whole palette swaps in one place:

| Role | What it colours |
| --- | --- |
| `bg` / `night` | page background, fog base, the void |
| `shadow` / `surface` | shadows, panels, raised surfaces |
| `curtain` | the curtain velvet, the route curtain |
| `canvasA` / `canvasB` | the tent's two stripe colours, banner grounds |
| `signal` | the main accent: active states, the follow-spot's edge, key lines |
| `hot` | the rare loud accent: the primary CTA, the card's red-suit replacement. Max ~3% of a frame |
| `interact` | hover, focus ring, a second bulb colour |
| `poison` | a very rare extra accent for one act world |
| `fill` | the moon or fill light and rims, secondary text |
| `lightCore` / `lightHalo` | bulbs, the follow-spot, flames (replaces tungsten amber) |
| `text` | headings and body text |
| `metal` | trim, tassels, frames, the card's edge foil (replaces brass and gold) |

- 3D: one `look.ts` preset per palette, selectable with `?look=<id>`. Keep `moon` and `before` reachable for comparison.
- CSS: the same roles as custom properties in `tokens.css`, switchable with `<html data-palette="<id>">` (and `?palette=<id>` for review), so the 2D site and the 3D match.
- Canvas-painted textures (`tentArt.ts`, `ringArt.ts`, `cardArt.ts`, `PaintedBanner.tsx`, `Outside.tsx`, `textures.ts`, `TitleSign.tsx`, `Signpost.tsx`) read their colours from the active preset, not from literals.

### 3.2 Starting directions (build at least these four; refine freely)

Hex values are a starting point. Tune them on screen, and keep text contrast at WCAG AA or better.

| | A · Violet Night | B · Poison Carnival | C · Midnight Sapphire | D · Jewel Box |
| --- | --- | --- | --- | --- |
| Idea | the user's example: deep violet dusk, spectral and cold | toxic teal and absinthe, a circus gone sick | moonlit indigo and ice, elegant and eerie | many jewel colours on near-black: each act a different gem |
| `bg` | `#07040D` | `#030D0C` | `#04060F` | `#050407` |
| `surface` | `#1C0F2E` | `#0A2420` | `#0F1733` | `#15101C` |
| `curtain` | `#4B1F7A` violet | `#0E5048` deep teal | `#1D2A6B` sapphire | `#3A1460` amethyst |
| `canvasA` / `canvasB` | `#4B1F7A` / `#D9CFE6` | `#0E5048` / `#D8E6DA` | `#1D2A6B` / `#D6DEF2` | `#3A1460` / `#0E4D44` |
| `signal` | `#7A2CFF` ultraviolet | `#2EE6B0` poison mint | `#4C7DFF` electric blue | `#7A2CFF` amethyst + `#1FD1A0` emerald |
| `hot` | `#FF3EC8` fuchsia | `#E040FB` magenta | `#FF5FA2` rose | `#FF3EC8` fuchsia |
| `interact` | `#2EE6D6` teal | `#A6FF4D` absinthe | `#7FF0FF` ice cyan | `#2EC8FF` sapphire-cyan |
| `poison` | `#A6FF4D` | `#B48CFF` lilac | `#B48CFF` amethyst | `#A6FF4D` |
| `fill` | `#C9D4FF` silver moon | `#BFFFE8` pale mint | `#C9D8FF` moon | `#D0D6FF` |
| `lightCore` / `lightHalo` | `#F6F0FF` / `#B48CFF` | `#EFFFF6` / `#5CFFC0` | `#F2F7FF` / `#7FB0FF` | `#FFF6FF` / colour per string |
| `text` | `#EEE7F6` lilac-bone | `#E6F2EA` | `#E8EEFA` | `#F0EAF4` |
| `metal` | `#9A93AE` pewter | `#5E8C80` verdigris | `#A9B4C8` silver | `#8E8AA0` gunmetal |

If the user wants "violet with other colours", D is the most direct answer. A, B and C are the clean single-world alternatives. Offer a mix if two directions each have something good.

### 3.3 Rules that hold whatever palette wins

- **No red, yellow, amber or gold as design colours.** Bulbs and the follow-spot use `lightCore`/`lightHalo`, never tungsten amber. Metal is `metal`, never gold.
- About 70% of every frame is dark (`bg`/`surface`), about 22% the palette's main light, about 5% `interact`/`fill`, and about 3% `hot`/`poison`. Saturated colour is rare and deliberate.
- **Each act owns a colour world**, built from the palette's accents so the four acts are clearly different: (I) `signal` + `fill`, (II) `interact` + `hot`, (III) `poison` + `signal`, (IV) `interact` + `poison`. Apply it to fog, rim, under-light and practicals, and make it obvious on screen.
- **Card suits:** spades and clubs in ink black; hearts and diamonds in the palette's `hot`.

### 3.4 Where colour lives (all of these must move to the roles; don't miss any)

- `src/three/look.ts`: every field (`keyTint`, `rim`, `beams`, `stripes`, `drape`, `practical`, `under`, `paint`, `trim`, `acts`, `titleFace`, `carpet`, `wood`, `bloom`). `Direction.tsx` has a hard-coded `washL` colour (`#ff7a30`); also check `Atmosphere.tsx`, `Moments.tsx` (gas lamps) and `StageScene.tsx` (practicals).
- `src/styles/tokens.css` and every stylesheet: about 50 hard-coded warm hex values in 11+ files (`#c3101f`, `#ffb45a`, `#5c0710`, `#b30d1b`, `#8a0f1c`, `#e0b25e`, `#a8823e` and so on), plus about 44 lines using `rgb(195 16 31 …)` or `rgb(255 180 90 …)`, and about 90 uses of `var(--candy*)`, `var(--blood)` or `var(--tungsten)`. Map each to a role.
- GLB vertex colours: the carousel horses (`scripts/blender/carousel.py` → `paint_horse`) and props. Re-bake them in Blender (see the README) or tint them in `restyleScene()`.
- The 2D site: nav, footer, buttons (`.ticket-btn` is red), the loader poster, the gate ticket, the route curtain (`RouteCurtain.tsx`), every inner page, focus rings, and `theme-color` in `index.html`.

### 3.5 The client's art

The cast paintings (`public/assets/cast/*-ghost.webp`) and the jack-in-the-box clown are client art. **Don't repaint or hue-shift them.** Make them belong to the chosen palette through light: a cold key, a rim in the act's colour, and fog that matches. The client's mock (`mock-home.jpg`) has a red curtain; the new curtain colour departs from it. Say so at the checkpoint so the user can confirm with the client.

## 4. Audit: what is wrong today (fix every item)

### 4.1 Intro: loader → gate → curtain

- **The curtain opening doesn't exist in the current look.** `Hero.tsx` tweens `stage.curtain`, `stage.seamSpot` and `stage.candles`, but `StageScene.tsx` only renders `<HouseCurtain>` when `!restyled`. In the moon look, nothing draws a curtain; the seam spot (`Direction.tsx`, intensity `220 * seamSpot`) lights empty midway. What the visitor actually gets is "Ladies & Gentlemen" text fading over a dark midway (`shots/v3-desk/02-closed.png`, `03-opening.png`).
- The loader's first screen is an almost empty purple-black frame with "Polishing the masks…" (`01-loader.png`). It reads as broken for the first second.
- The tweened values `candles` and `signDrop` and the old proscenium timings are leftovers of the gilt stage. Clean them up or give them a job.

### 4.2 Outside (scene 0)

- The frame is mostly black. The tent, the title and the signpost are small and in the middle, and the huge sideshow banners in the foreground crop the left and right edges with half-visible boards.
- The **ELAN & NVISION** title is small, grey and not the brightest thing on screen.
- The HTML layer competes with the 3D: date block, two CTAs, "scroll once to enter", the round "DRAG" look-pad and the scene dots all sit on top of it.

### 4.3 The ring and the stage (scene 1)

- **A small carousel in a big black void** (`10-scroll-03.png`, `_strip.jpg` frames 03–06). The ring and its bulb rim read as a cake on a turntable. About 60% of the frame is empty black. The tent's interior structure (king poles, rigging, canvas) is invisible, and so are the 5,000 seated figures.
- No depth layers and no foreground. Contrast comes only from bulbs.

### 4.4 The characters (acts I–IV)

- The **painted banners read as framed posters on an easel**: a flat rectangle with a thick grey border (`paintGround`: `#d8ccb2` 40 px stroke). The title at the top is clipped by the frame edge on desktop ("THE RINGMASTER", "THE VANISHING MAN"). The script subtitle sits on the figure's feet.
- The relief/"living painting" effect is subtle to invisible at this camera distance.
- The act colour worlds barely register. Everything is the same murky red-brown.
- The magician's nine orbiting small cards and the drifting confetti cards look like debris, not magic.

### 4.5 The card throw (`ThrownCard.tsx`, `scenes.ts`)

Look at `shots/card1/sheet.jpg` frames 5–9:

- **The card overfills the screen.** The flight ends at a "near point" (`spot.d * 0.68`) that's closer than the rest spot. For roughly half a second the whole viewport is red card back, and it then springs back. It reads as an obstruction, not a throw.
- **Cheap effects:** five additive ghost copies (visible as outline duplicates), a big gold shockwave ring around the card as it flips (frame 10), and a blurred white glow frame (`cardGlow`) that makes the resting card look like a glowing UI panel.
- **The resting card is unlit.** Its face uses `emissiveIntensity 0.86` with `toneMapped: false`, so it's flat and paper-white, with no light falloff and no sense of material. It looks pasted on top of the 3D scene.
- **The card face duplicates the banner.** The newest version puts the performer's portrait in an arch on the card, right next to the same painting on the banner. The face is also crowded: corner index, portrait, medallion, category, title, three-line description, three columns and a button.
- Timing: windup 1.7 s + throw 0.62 s + catch 0.82 s + settle 1.7 s = **4.8 s from gesture to a settled card.** Too slow for "one gesture, one act".
- Mobile (`card3m`): the card's Register button lands behind the hero's bottom UI.

### 4.6 The audience (`House.tsx`, `Audience.tsx`)

- About 5,000 instanced low-poly figures that end up as invisible black silhouettes. That's a lot of GPU cost for nothing on screen. The pass 3 brief already flagged the "peg-people" look.

### 4.7 The tooling lies

- `scripts/show-test.mjs` and the card shot scripts set `stage.show` directly (`__elan.setShow`). That bypasses the scene controller, so the scene index stays at 0. Every act screenshot shows the dots on "Outside" and the outside HTML overlay (date, CTAs, signs) still drawn over the act. **Fix the scripts to drive `__elan.goToScene(i)`** (and record real-time frames during the tween), so the shots show what a visitor sees.

## 5. Direction, scene by scene

Keep the scene model: **one gesture plays one scene**, the move plays by itself, and it's reversible mid-move (`scenes.ts`, pure `sampleShow()`). Re-tune the timings below.

### 5.1 Loader and gate

- The loader opens on something, never an empty frame: the admission poster is visible from the first paint, lit by a spotlight in the palette's `signal` colour, with drifting dust. The 34-bulb progress marquee uses `lightCore`/`lightHalo`.
- The ADMIT ONE ticket: pale `text`-coloured stock, ink in `surface`, a stamp in `hot`, and `metal` perforation. The tear on *Enter* stays.

### 5.2 The curtain opening (make it real; this is the first impression)

- After the ticket tears, the visitor faces a **closed velvet curtain in the `curtain` colour** that fills the screen. It's real 3D cloth: deep folds, a crushed-velvet sheen, a heavy `metal`-fringed hem, a scalloped valance with tassels and a faint embroidered pattern. Reuse `Curtains.tsx` / `createVelvet()` re-coloured to `curtain`, and render it in the violet look, placed in front of the midway camera (`OUT_Z`).
- Beat by beat (desktop ~3.2 s, skip makes it ~1.2 s):
  1. Black. A cold follow-spot snaps on to the seam (0.4 s). Something presses against the cloth from behind once.
  2. "Ladies & Gentlemen" and "the doors are locked. the show begins." appear in the spot, on the curtain, not floating over the scene.
  3. The curtain **parts from the centre and gathers to the sides** (power3.inOut, about 1.8 s). It isn't a slide: the folds bunch as it travels, the hem lags and swings, then it settles into tie-backs with one small bounce. Coloured light (`signal`) spills through the opening gap before it's wide.
  4. Behind it, the midway is already alive. The camera starts its slow push as the curtain clears, the festoon bulbs flicker on string by string, and the title marquee drops on its chains.
- Drive the curtain from the existing `stage.curtain` value so skip, reduced motion (curtain simply open) and the no-WebGL fallback (`HeroFallback.tsx`, already uses `--open`) all keep working. The CSS fallback curtain uses `curtain` too.

### 5.3 Outside: the midway (scene 0)

- **Compose like a poster.** The big top is the hero of the frame, lit from inside, with `canvasA`/`canvasB` gores and the performers' shadows moving on the canvas (keep the shadow play: it's the money shot). The title **ELAN & NVISION** is the brightest, sharpest thing in the frame, in `text` with a `signal`-coloured neon edge.
- Foreground depth: one festoon string crosses near the lens (soft focus), and wet ground reflects the bulbs. The sideshow banners frame the avenue without being cut in half by the screen edge.
- **HTML layer:** keep only the date line, one primary CTA (`hot`) and a quiet "scroll to enter" cue. Move the countdown and the About/Theme/Pronite signs onto the 3D signpost and a small menu. Hide the look-pad by default (show it only on first drag or on keyboard focus).

### 5.4 Into the circus and the stage (scene 1)

- The flight (≈2.6 s, power2.inOut): down the avenue, through the flap (a brief dip to black as you pass the canvas), and out over the seats to a **low three-quarter view of the ring**. The ring must fill about 55–65% of the frame width on desktop.
- **Light the tent's interior so it exists:** king poles with moonlit edges, rigging lines catching rim light, `canvasA` and `canvasB` canvas gores, two or three volumetric beams in `lightHalo` in dusty air, and the follow-spot as a hard `lightCore` pool on the sawdust. Black areas should have readable silhouettes in them, not nothing.
- Ring: sawdust in a cool desaturated tone of the palette, the curb in `surface` and `canvasB` enamel with chips, and `metal` nail heads. Bulb rims in `lightCore`/`lightHalo`, with `interact` every fifth bulb.
- The broken carousel is the centrepiece: lacquered in the palette's dark tones, mirrors that catch the beams, `metal` twist poles, horses re-painted (Blender re-bake or material tint) in `text`, `signal` and `interact`.

### 5.5 The characters (acts I–IV): **2D layered paintings with parallax, no 3D bodies**

**Decision (the user's):** the circus stays 3D, but **the characters stay 2D**. The 3D bodies (`Performer.tsx`, `public/models/cast/*`, the Hunyuan shapes in `asset-src/blender/cast-gen/`, and a card-throw test in `asset-src/blender/cast-anim/`) were tried and rejected: they don't look good. Don't build, generate or rig 3D characters. Make the client's paintings themselves look alive and deep, through **layered 2D parallax**.

**1. Cut each painting into depth layers.** From `design-refs/cast/*.jpg` (full resolution) and the existing cut-outs in `design-refs/cast/cut/`, split each performer into **5–7 layers**, back to front, for example:

| Layer | Ringmaster | Clown | Jester | Magician |
| --- | --- | --- | --- | --- |
| far | coat tails and lining behind the legs | ruffs and coat-tails behind | the far sleeve and hat bell | cape behind |
| body | legs and torso | body | body | body |
| far arm | cane arm and cane | far arm | far arm | far arm |
| head | head and hair (separate, so it can turn and tilt) | head (with the red nose and grin) | both faces and hat | head and top hat |
| throwing arm | the card arm as **upper arm + forearm + hand** on pivots at shoulder, elbow and wrist | likewise | likewise | likewise |
| fx | the card fan, sparkle, smoke | balloons, glint | harlequin diamonds | smoke curling from the hand |

- **First ask the user whether the client has the layered source files (PSD/Procreate).** Real layers beat any automatic cut. If not, cut them with a script: masks from the existing cut-outs, plus a segmentation model (e.g. SAM 2, which runs locally on the user's RTX 4070), refined by hand where needed.
- **Fill what's behind every moving part** (inpaint the torso behind the arm, the collar behind the head, the background behind the coat-tails, e.g. with LaMa locally or careful clone/blur), so nothing tears when layers move. Feather every layer edge by 1–2 px, and keep the original line work crisp.
- Export each layer as a premultiplied-alpha WebP (2048 px tall on high, 1024 on low), with an atlas or JSON of pivots and depths. Write it as a reproducible script in `scripts/` (like `build-ghosts.py`), and keep the masks in `asset-src/` so the cut can be rerun.

**2. Stage the layers in the 3D scene as a parallax stack.** Each layer is a textured plane at its own depth (about 3–25 cm apart, ~0.6 m total) inside the banner, so the **real camera moves produce real parallax**: the flight in, the slow arc once an act settles, the cursor lean and the free look. Add a small cursor-driven offset on top (front layers move more) for extra depth when the camera is still. Keep the stack shallow enough that the figure never looks like separated cards from the act camera; check from the most extreme look-around angle.

**3. Bring them to life (idle, per layer, subtle).** Breathing (body and head layers rise and fall a few mm, out of phase); the head turns and tilts towards the cursor on its pivot; coat-tails, ruffs and capes sway on their own slow clocks; an occasional blink (painted closed-eye overlay or a squash of the eye region) and an eye glint that tracks the light; the act's colour as a rim light along layer edges (a soft edge glow from the layer's alpha). Keep it restrained: a living painting, not a puppet show.

**4. The card throw is the painted arm's flick.** The throwing arm's three layers rotate on their pivots: a short coil back (shoulder and elbow fold, wrist cocks), a fast snap out (4–5 frames at 60 fps), the wrist flicking past, then settling into an open-hand present pose. **The 3D card leaves the painted hand at the snap** (`show.grip` becomes the hand layer's fingertip pivot, in world space). Sell it with motion smear on the moving arm (a short directional blur or two stretched copies at low opacity, only during the snap), a small lift of the head layer, and the body layer turning a few degrees with the throw.

**5. The banner around them.**

- **No more framed posters.** Each performer arrives on a **real sideshow banner**: heavy canvas with rope ties and grommets along the top batten, gentle folds, a painted border in `metal` and `signal` with corner flourishes, and the act's title lettered **inside** the banner on a painted ribbon, fully in frame at every aspect ratio. Paint it with the `paintGround()` canvas, and drop the flat grey `strokeRect` frame.
- **Break the frame.** The front layers (head, the throwing hand, the prop) **extend past the banner's edge**, the classic sideshow trick, so the character reads as stepping out of the canvas.
- Presence: frame each act so the figure is 65–75% of the frame height on desktop, with the throwing hand clear of the card's landing spot.
- Entrance: the previous banner is hauled up into the dark (0.5 s), there's a beat of black with only eyes in the seats (0.3 s), then the next banner **drops and unrolls** (exists: `dropEase`, `uRoll`), the layers settling a beat after the cloth (overlap), with a light-up in the act's colour world on landing.
- Replace the magician's orbiting small cards and the confetti with **one** deliberate magic motif per act, living on the `fx` layer: smoke in the act colour curling from the magician's hand, a balloon for the clown, mirrored harlequin diamonds for the jester, the card fan's sparkle for the Ringmaster.
- The relief warp in `PaintedBanner.tsx` (`uRelief`, `-depth.webp`) can stay as a gentle per-layer bulge if it helps the volume, but the layers do the main work. The old single-plane warp of arms and head is replaced by the real layer pivots.
- Clean up the dead 3D cast path (`Performer.tsx`, `poses.ts`, `public/models/cast/`, `scripts/build-cast.py`, the Hunyuan scripts) only after confirming nothing imports it, and say what you removed.

### 5.6 The audience

Pick one direction and execute it well. Recommended: **the ghost audience.** The circus closed in 1927, so the house is full of **spectral spectators**: a few hundred translucent figures (not 5,000) in the near and middle rows, drawn as soft silhouettes in `fill`/`interact` with a fresnel edge and faint internal glow, flickering in and out, their heads turning to follow the visitor down the aisle, with a few pairs of brighter eyes. The far rows dissolve into haze. This is cheaper than the current instanced crowd and gives the dark something to show.

- Reuse the `House.tsx` layout and head-turn logic and the Blender figure variants (`audience.glb`), but with a new translucent material (additive or premultiplied, depth-sorted per wedge, no shadows).
- In blackouts and act cuts, only their eyes stay lit.
- Low tier: the painted rows (`Audience.tsx`) in the chosen palette.

### 5.7 The card throw (rebuild the choreography)

Target: **gesture → card readable in ≤ 3.0 s; fully settled ≤ 3.6 s.** Re-tune `scenes.ts` (`windupProgress`/`throwProgress`/`catchProgress` durations) and `ThrownCard.tsx`.

1. **Conjure (0.35 s).** In the painted hand, a small puff of smoke in the act colour and sparks in `lightHalo`; the card appears small (≤ 8% of screen height), back towards us.
2. **Cock (0.25 s).** The wrist curls back, a tiny anticipation pull.
3. **Throw (0.55–0.65 s).** The card spins flat in its own plane (2–3 whole turns, bleeding off), on a slight arc, growing as it comes. **At no point does it exceed about 70% of the viewport height, and it never covers the performer's face.** No ghost copies: use at most one short, thin motion streak in the act colour, and a light motion-blur feel from rotation only.
4. **Catch (0.35 s).** It brakes **at its rest spot** (no near point that overfills the screen), with a small overshoot of ≤ 4% scale and ≤ 3° of tilt. It flips to its face with a spring (outBack), and a single soft light sweep runs across the face. **No gold shockwave ring and no white glow frame.**
5. **Rest.** It hangs in the air, breathing slightly and leaning towards the cursor (exists). It sits **in** the scene's light: a soft dark drop shadow behind it to separate it from the stage, a cold key from the follow-spot's side, a subtle rim in the act colour on the edge, and a gentle light falloff across the face. Text stays razor sharp: keep it in the after-grade `CardPass`, but use a properly lit material (low emissive, a small dedicated light rig) instead of `emissiveIntensity 0.86, toneMapped:false` flatness. Add a very slight paper bend (a few mm of curvature) so it's not a perfect plane.
6. **Leave (0.35 s).** On the next gesture it's flicked off edge-first, and the next act begins.

Keep: the live Register `<a>` projected over the printed button every frame, `show.ctaHot`, keyboard focus carrying the visitor to the act, reduced motion (card simply in place), and the screen-reader list of acts. On phones, the card rests in the lower half and **nothing in the HTML layer overlaps it**. Check the Register button is fully tappable (≥ 44 px).

### 5.8 The card design (`cardArt.ts`)

- **Back:** stock in the palette's deep `curtain`/`surface` colour with a vignette, a fine harlequin lattice of suits in a light tint, a `metal` chain border, and the medallion with the eye and "ELAN · NVISION / MMXXVII" in `text`. Check that the arc lettering reads correctly (not mirrored or overlapping) on the face that's visible in flight.
- **Face:** pale card stock (a cool off-white that suits the palette) with linen texture, black ink, and **hearts and diamonds in `hot`, spades and clubs in ink**. **Drop the portrait**: the painting is right beside the card. Instead use a large ornamental suit pip in an engraved oval (court-card style flourishes, guilloche in a faint `signal` tint), the category in small caps, the title in Cormorant italic, a two-line description at most, then date · venue · team on one clean row, then the Register button (ink block, pale lettering, a thin `hot` inner rule). Corner indices in Pirata One. The edge foil is `metal` (or iridescent), never gold.
- Fewer elements, more air. The card must be readable at its rest size on a 1366×768 laptop and on a 390×844 phone. Test both.

### 5.9 Motion principles (apply everywhere)

- Every move has **anticipation, a decisive middle and a settle**. No linear tweens on anything the eye follows. Overshoots are small (≤ 4%).
- Use the camera to sell it: a slight push-in during throws, a short hold when an act lands, and handheld breathing only when still (exists; keep it subtle).
- Transitions between acts: banner up (0.5 s), cut to black with eyes (0.3 s), stage turn hidden in the dark, banner down (0.9 s), card (§5.7). **Total gesture → readable card ≤ 3.0 s.**
- Respect `prefers-reduced-motion`: cuts and short crossfades, curtain already open, card in place.

### 5.10 The outro (scene 6)

Keep the idea (backing out through the flap, bulbs dying, the silhouette in the door, "JANUARY 8 · 9 · 10. COME BACK."), re-coloured. The board is painted in `text` on `curtain`, with "COME BACK" in `hot`. Make sure the page hand-off below feels continuous: the first story section's background matches `bg`.

### 5.11 Inner pages and shared UI

- A palette pass on every page (§3.4), not a redesign. Buttons: primary is `hot` with a `text` label; secondary is an outline in `signal`. Focus is an `interact` ring. Section stripes and bands use `canvasA`/`surface`.
- The route curtain (`RouteCurtain.tsx`) uses the same velvet as the home curtain.
- Text contrast stays WCAG AA at minimum (check `text`, `fill`, `signal` and `metal` used as text, in every palette).

## 6. Performance and fallbacks (unchanged requirements)

- Quality tiers (`src/lib/device.ts`), the resolution tuner (never below 1× DPR), the no-WebGL CSS stage, context-loss handling and pausing when off-screen all keep working.
- Budgets: high tier ≥ 55 fps on a mid laptop GPU at 1080p; medium ≥ 45 fps; low ≥ 30 fps. Measure with `node scripts/perf.mjs` before and after, under the same conditions, and report both numbers. The ghost audience should **lower** cost compared with the 5,000-figure crowd.
- Keep MSAA off in the composer (see the README) and keep SMAA.

## 7. Keep (don't break)

The scene controller and its gesture logic (trackpad momentum = one scene, reversal mid-move, keys, swipe, dots, hash deep links, release and re-entry). The pure `sampleShow()`. The projected Register link. `src/data/**` content (including the "1st Nov" card dates, which the user wants left as they are). Routing and the route curtain. Opt-in sound only. Reduced motion, keyboard and screen-reader paths. The `scripts/*.mjs` checks (fix them per §4.7, don't delete them).

## 8. Process

**Phase 0: colour (checkpoint with the user).** Do §3.1 (roles, switchable presets) and build the four directions of §3.2. Render the **same five frames** in every palette: the closed curtain, the midway, the ring wide, the Clown act with its card, and one inner page (desktop 1440×900). Make one comparison sheet per frame, palettes side by side, plus a phone sheet. Stop and ask the user to pick one or describe a mix. Phases 1 and 2 use the chosen palette.

**Phase 1: the vertical slice (checkpoint with the user).** In the chosen palette, build the **curtain opening**, the outside composition, the flight into the ring, **Act II (the Clown)** at final quality: the clown cut into layers and alive with parallax (§5.5), the new banner, the painted-arm card flick, the ghost audience, the new card throw and the new card design. Then stop and show:

- a contact sheet of the intro (loader → gate → curtain closed → parting → open → midway), 10–12 frames at real timing;
- a contact sheet of scene 1 and the Clown act from gesture to settled card, sampled every ~150 ms from a real `goToScene()` run (desktop 1440×900 and phone 390×844);
- a before/after pair for the outside, the ring and the act;
- perf numbers before/after;
- a short clip or frame sequence of the camera arcing round the layered clown, proving the parallax holds without gaps;
- a short list of anything you deviated on and why.

**Phase 2: everything else.** The remaining three acts, transitions, outro, the 2D palette pass across the site, fallbacks, then the full checks.

**Verification you must do (look at every image yourself):**

1. `node scripts/scene-checks.mjs` and `node scripts/show-checks.mjs` pass (update them where the timings changed).
2. `node scripts/routes-test.mjs http://localhost:5173 shots/v4-routes`: no console errors, no horizontal overflow.
3. `node scripts/shots.mjs` for desk, mobile, reduced motion and no-WebGL into `shots/v4-*`.
4. `npm run build` and `npm run lint` are clean.
5. Grep the source for every retired warm hex value (§3.4) and report what is left and why (client art only).

## 9. Acceptance criteria

- [ ] The first second of the page shows designed content, never an empty frame.
- [ ] The user picked a palette from side-by-side comparison sheets, and every colour comes from its roles (one switch changes 3D, canvas art and CSS together).
- [ ] A **real 3D velvet curtain** parts with weight and reveals the midway; skip, reduced motion and the no-WebGL stage all work.
- [ ] No red, yellow, amber or gold remains as a design colour anywhere (3D, canvas art, CSS). The client's character paintings are unchanged.
- [ ] Each act's colour world is clearly different from the others.
- [ ] Outside: the title is the brightest element; the frame is composed with foreground, middle and background; the HTML layer is reduced to date + one CTA + a cue.
- [ ] Ring: it fills 55–65% of the frame width; the tent's interior is visible; no large dead-black areas without silhouettes.
- [ ] Characters: 2D layered paintings (no 3D bodies) with real parallax under camera moves and cursor, no tearing or gaps behind moving layers from any allowed view angle; living idle motion; the painted arm flicks the card; they read as sideshow banners with the performer stepping out of them; titles are fully in frame; each act's colour world is obvious.
- [ ] Audience: the ghost audience is visible, eerie and cheaper to draw than before.
- [ ] Card throw: readable ≤ 3.0 s after the gesture; never more than ~70% of viewport height; no ghost copies, gold ring or white glow frame; the card looks lit and physical but stays razor sharp; the Register link works for mouse, keyboard and touch, and nothing overlaps it on phones.
- [ ] Card design: no portrait; pale stock, black ink and `hot` red suits, `metal` edge; legible at 1366×768 and 390×844.
- [ ] Perf budgets met on all tiers; build, lint and all scripts pass.
- [ ] **Nothing committed.** The final message lists every changed file and how to review it (`git diff --stat`).
