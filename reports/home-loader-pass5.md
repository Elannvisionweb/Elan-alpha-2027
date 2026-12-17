# Home loader, pass 5: checking the Scene-0-only proposal

18 Dec 2026. This checks the claims in the pasted analysis ("defer inside, road, stage, inlays and house, and the gate reaches 2–3 s") against the code and fresh measurements. It also records the one fix that held up.

**Short version**
- **Deferring road, stage, inlays and house doesn't work.** Road (`midway.glb`) and stage (`pronite-stage.glb`) are large, central parts of the landing shot. House (the audience) fills Scene 1. Deferring them past the gate either pops them in on screen or moves the wait to after Enter.
- **The claimed 2.4 s compile saving didn't reproduce.** Alternating A/B runs here show no saving from the full skip set: start→compiled was 2.9–4.0 s with the skips and 2.6–3.1 s without.
- **One claim did hold: the second WebGL canvas (the thrown card) starts at boot and competes with the stage's warm-up.** Holding it back until the stage is ready cut the warm-up median from 3.57 s to 2.92 s, about −0.65 s. That change is committed as `bbe1a05`. A follow-up in the working tree, not yet committed, moves the card's own warm-up earlier; without it, the warm-up lands on the Enter click (§6).
- **What could safely move behind the gate is the inside-only textures**: velvet, curtains, act layers and the turntable AO, about 2.1 MB on the high tier. That only helps 4G. It needs its own Suspense boundary and a "Scene 1 ready" hold, so it's written up below as proposed code and not applied.

---

## 1. Method

- **Server:** the dev server on :5188. `?skip=` only works in dev.
- **Browser:** headless Chrome on the discrete GPU (`--force_high_performance_gpu`, ANGLE D3D11) at `?quality=high`.
- **Measures:** the `stage:*` performance marks and Scene 0/1 screenshots.
- **Run order:** variants alternate run by run. On this laptop the driver's shader cache and OneDrive sync make back-to-back runs drift by up to 1 s. Results from runs in sequence (all A first, then all B) are not reliable.

Probes are in the scratchpad: `skip-shots.mjs` (marks + screenshots per `?skip=`) and `scenes-probe.mjs` (frame times per scene; takes the `Q=` env for a query string).

## 2. Is "Scene 0 only" really Scene 0?

Scene 0 (the landing, before Enter) with each piece skipped, compared with the full scene:

| Skipped | What disappears from the landing shot | Safe to defer? |
|---|---|---|
| `road` (`midway.glb`, 2.98 MB) | Carousel, booths, the prize stand at left, the striped awning, the red stage steps at right. About 14 % of the frame changes. | **No.** It's in the opening shot. |
| `stage` (`pronite-stage.glb` + logo) | The Pronite LED stage and truss: the top-left third of the frame. | **No.** It's in the opening shot. |
| `inlays` (`plaza-inlays.glb` + brass) | Brass inlays in the plaza floor, low in frame. | Visible, but subtle. |
| `house` (`audience.glb`) | Nothing in Scene 0. **Scene 1 loses the whole audience** behind the ringmaster. | Only if it's ready before Scene 1. |
| `inside` (curtains, InsideShow) | Nothing in Scene 0. Scene 1 changes the most (15 %). | Only if it's ready before Scene 1. |

The pasted analysis's "full upfront vs Scene 0 only" row therefore compares the real landing with a landing that's missing half its set. The difference is what the visitor would see popping in.

## 3. Does skipping actually shorten the compile?

Three alternating rounds, dev, discrete GPU, high tier. Values are ms from `stage:start`:

| Variant | → compiled | → drawn (gate-ready) |
|---|---|---|
| full | 2859 / 3073 / 2559 | 3838 / 4324 / 3217 |
| skip all five | 4001 / 3337 / 2904 | 4910 / 4406 / 3643 |
| skip road | 3478 / 3137 / 2535 | 4398 / 4280 / 3171 |
| skip stage | 2579 / 2636 / 2771 | 3231 / 3318 / 3755 |

No variant saves seconds. The full skip set removes 20 of 155 programs. The compile wall time comes from what stays:
- Scene 0's lit materials;
- the post-processing chain;
- the PMREM filter for the environment light.

Each of these links synchronously through `getProgramParameter`, which is why `WebGLUniforms` and `WebGLExtensions.init` top the profile. `getExtension` stalls behind the same driver queue. The pasted 566 ms is most likely a run with the driver's shader cache already warm: the first seven runs in this session drifted from 3.1 s to 2.3 s in exactly that way.

## 4. Claims that held up, and what was done

### 4.1 The card canvas competes with the warm-up (fixed)
`CardCanvas` (`StageScene.tsx`) mounted with the stage. It took the same `active` flag, so its frameloop ran during the loader. Its `CardRoot` called `warmAll` twenty frames in, so a second context compiled the card's shaders on the same GPU process while the stage warmed.

Nothing the card draws is file-loaded: its faces are painted on a canvas. It's first thrown in Scene 1, which is the gate wait plus the curtain intro after the stage is ready. So it can simply mount once `sceneReady` is set:

```tsx
// StageScene, beside the other state
const ready = useApp((s) => s.sceneReady)
const [cardOn, setCardOn] = useState(ready)
if (ready && !cardOn) setCardOn(true) // latched: a replay resets sceneReady, and unmounting would drop the context

// render
{cardOn && <CardCanvas quality={quality} active={active} />}
```

**Measured: start→drawn, five alternating pairs**

| Card canvas | Runs (ms) | Median |
|---|---|---|
| At boot | 4342 / 3669 / 2993 / 3570 / 3147 | 3570 |
| Held back | 3922 / 3018 / 2921 / 2816 / 2924 | 2924 |

That's **−0.65 s** before the gate. The intro and Scene 1–2 frame times are in §6.

### 4.2 The WebGL probe context (not worth changing)
`hasWebGL()` (`device.ts`) creates and immediately loses one context to spot software renderers. Without it, a SwiftShader machine would download the 3D chunk and spend about 20 s warming at 1–2 fps. Most of its ~200 ms is the GPU process starting, which the real canvas would otherwise pay instead. So dropping it saves far less than 200 ms and loses the software-renderer guard. Keep it.

### 4.3 Top-level preloads (true, but only some can move)
`RoadProps`, `PlazaInlays`, `Pronite`, `House`, `CarouselCore` and `Midway` call `useGLTF.preload` at import, and `preloadStageTextures()` requests every texture. Per §2:
- the landing models have to stay;
- House and the inside textures could move, with the conditions in §5.

## 5. Proposed next step: inside-only assets behind the gate (4G only, not applied)

**Bytes before the gate that Scene 0 never shows**

| Asset | Size |
|---|---|
| Act layers, 4 performers at 2048 | ~0.9 MB (1024 on low: ~0.4 MB) |
| Velvet set | 0.47 MB |
| Curtains | 0.45 MB (half: 0.2 MB) |
| Turntable AO | 0.05 MB |
| `audience.glb` | 0.06 MB |
| **Total** | **~1.9 MB high, ~1.1 MB low** |

On 4G (~9 Mbit/s effective) that's about 1.5–1.8 s off the gate. On desktop and fibre it's roughly nothing, because there the gate waits on the GPU, not the network.

**Why this isn't a one-line change**
1. These components use `useLoader` and suspend. Today they share one `<Suspense>` with `World`. Mounted late inside that boundary, they would blank the **whole stage** to the fallback while their textures load. They need their own boundary inside the tent's `Zone`.
2. Their shaders and textures must be warm before the camera enters the tent. Otherwise the first Scene 1 frame stalls 100–300 ms. Either `Warmup` takes them on after mount (it already compiles late objects at 3 ms a frame after the gate), or a short `FirstFrame` pass runs for that subtree.
3. If a visitor clicks Enter at once on a slow line, the textures may still be downloading when the curtain opens. The intro then has to hold at the curtain until they're ready, or the act appears without its cast. On 4G that moves ~1.5 s from before the gate to after Enter.

**Sketch**

```tsx
// StageScene World: tent interior in its own boundary, mounted once the stage is ready
const insideOn = useApp((s) => s.sceneReady) // latch like cardOn
<Zone kind="inside">
  {insideOn && (
    <Suspense fallback={null}>
      <InsideSet quality={quality} />   {/* BigTop velvet, Turntable, acts, curtains, House */}
      <InsideWarm onWarm={() => useApp.getState().setInsideReady()} />
    </Suspense>
  )}
</Zone>

// preloadStageTextures(): keep only what Scene 0 shows; export the rest
export function preloadInside() { for (const l of insideLists()) useLoader.preload(BitmapTextureLoader, l) }
// called from the gate's mount (Loader) so the fetch starts while the visitor reads the poster

// Direction / intro timeline: before the curtain opens
await waitFor(() => useApp.getState().insideReady)
```

**Recommendation:** do this only if 4G gate time matters more than a possible hold at the curtain. Any version of it needs a 4G run that clicks Enter immediately, with a Scene 1 screenshot, before it ships.

## 6. Follow-up: the card's warm-up met the Enter click

The first version of 4.1 was committed as `bbe1a05` while testing was still going on. It kept the card's `warmAll` at frame 20 after mount. Mounted at `sceneReady`, the new context's creation stretches those frames, so frame 20 arrived just as the visitor clicked Enter. Logging long frames against marks around the click showed:

| Variant (Enter clicked 1.5 s after the gate appears) | Long frames in the first 8 s after Enter |
|---|---|
| Card at boot (before `bbe1a05`) | none, none, none |
| `bbe1a05` (deferred, warm at frame 20) | 133 ms, 116 ms, 117 ms, each right at the start of the intro |
| **Working tree (deferred, warm at frame 3)** | none; 67 ms once; none. The card finishes warming 0.2–0.8 s *before* Enter |

1.5 s is about the earliest a person can click: the Enter button slides in from 1.4 s to 2.2 s (`gate.css`). The slide runs on the compositor, so it keeps moving while the main thread is busy.

**Instant click.** Enter is auto-focused, so a visitor can press the Enter key the instant the gate appears. In that case:
- the held-back card costs a ~400 ms stall at the start of the intro;
- with the card at boot, the stall is ~300 ms.

That's the one trade-off of this change.

**The uncommitted follow-up** (`StageScene.tsx`, `CardRoot`):

```tsx
// the canvas now mounts once the stage is warm, with the gate up: warm three frames in, not twenty
if (warmed.current++ === 3) void warmAll(gl, scene, camera).finally(() => prerender(gl, scene, camera, false))
```

## 7. Verification of the working tree

- `npx tsc -p tsconfig.app.json --noEmit`: passes.
- `npm run lint` (oxlint): exit 0, with no findings in `StageScene.tsx`.
- `npm run build`: passes.
- **Desktop frame times (dev, integrated GPU, low tier):**
  - gate 4.66 s;
  - intro 54.5 fps;
  - Scene 1 59.7, Scene 2 54.7, Scenes 3–6 56–60;
  - Explore 60;
  - no console errors.
- **Phone, 4× CPU throttle on the dev server: unusable.** Two runs disagreed completely. Under throttling the dev server loads modules lazily. The production-build runs below replace them.

### 7.1 Rerun on the production build (after freeing ~32 MB of stale Chrome profiles)

**Phone, 4× CPU throttle (fps)**

| Run | Gate | Intro | S1 | S2 | S3 | S4 | S5 | S6 | Explore |
|---|---|---|---|---|---|---|---|---|---|
| Enter clicked instantly | 8.4 s | **38.8** | 58.3 | 39.9 | 60 | 58 | 58 | 58.3 | 59.8 |
| Enter clicked at 1.5 s | 9.5 s | 56.0 | 57.3 | 33.8 | – | – | – | – | – |
| Enter clicked at 1.5 s | 8.3 s | 55.5 | 59.3 | 47.4 | 58.7 | 60 | 60 | 57.7 | 57.0 |
| *Pass 4, instant click* | *7.9 s* | *54.6* | *59.3* | *49.4* | *60* | *60* | *60* | *60* | *59.5* |

- **With a human-speed click, the intro is as smooth as before or slightly better** (55.5–56 against 54.6).
- **An instant click on a phone is the one regression.** It drops the intro from 54.6 to 38.8 fps on average. The card canvas's context creation and first frames land in the first second of the intro, and 4× throttling stretches them. A person can't see the Enter button before 1.4 s, but they can press the Enter key, because the button has keyboard focus.
- **Scene 2 swings run to run** (33.8–47.4; pass 4 measured 49.4). That's the Explore pre-warm, which the card canvas doesn't touch. Pin it down with alternating runs before reading anything into it.

**Gate time, high tier**

| Profile | This build | Pass 4 |
|---|---|---|
| Desktop | 6.20 / 6.04 / 6.14 s | median 6.08 s |
| 4G | 18.8 s, then 15.6 s | 14.6 s |

- **Desktop: no change.** The 0.65 s the alternating dev runs showed doesn't show up here, against pass-4 numbers from a different day. A same-session A/B needs a second production build, and there's no disk space for one.
- **4G: within noise.** The 18.8 s run spent its time on the network; the home chunk alone took 5.0 s, against 2.0 s in the second run. Bytes before the gate are unchanged at 13.54 MB.

**CSP and console (production build, every route, including the map iframe and campus live location):** no violations, errors or failed requests.

**Routes test**
- **Dev:** 119/122. The three failures are the sponsors h1 and the 404 heading, which another agent is rewriting right now (uncommitted edits to `sponsors.ts`, `NotFound.tsx` and `scripts/routes-test.mjs`).
- **Production:** stops at the home bill step. The test jumps past the hero through `window.__elan.goToScene`, which `Hero.tsx:44` only exposes in dev builds, so it can never pass on production. Run it against dev.

### 7.2 Verdict on the card change
- **Keep `bbe1a05` plus the frame-3 follow-up** if a 0.65 s shorter gate on desktop is worth it. The dev A/B showed that gain clearly. The production comparison here is against another day's numbers and didn't show it.
- **The cost** is a rougher first second of the intro when someone presses Enter the instant the gate appears, mostly on slow phones.
- **To remove that cost:** ignore Enter until the button has slid in (1.4 s). That matches what a mouse or touch user can do anyway. Done in §8.

## 8. The gate holds early input (applied, uncommitted: `src/components/Loader.tsx`)

**What happens now.** A click or tap that tears the gate within its first 1.4 s isn't dropped: it's held and honoured at 1.4 s. The same goes for the gate's own global wheel, key and pointer listeners. 1.4 s is `GATE_ARM_MS`, which matches the Enter button's slide-in delay in `gate.css`. Input after that tears at once, as before. The 4.2 s auto-tear is unaffected.

```tsx
const GATE_ARM_MS = 1400 // gate.css: .gate__enter starts sliding in at 1.4s

const armAt = useRef(0)
const held = useRef(0)
const tear = useCallback(function tearNow() {
  if (tornRef.current) return
  const wait = armAt.current - performance.now()
  if (wait > 0) {
    if (!held.current) held.current = window.setTimeout(() => { held.current = 0; tearNow() }, wait)
    return
  }
  tornRef.current = true
  // ...unchanged
}, [])
// in the gate effect: armAt.current = performance.now() + GATE_ARM_MS; cleanup clears held
```

**Not covered: the skip path.** It's existing behaviour, left as it is. An Enter key, wheel or swipe during loading (once assets are in) is handled by Hero's "skip" intent (`Hero.tsx:177`). The gate then never appears and the intro fast-forwards. That path doesn't go through `tear`, so the hold doesn't apply. It's a deliberate rush, and it was already the case before this pass.

**Measured (production build)**

| Check | Result |
|---|---|
| Desktop, click at 0 s / 0.8 s / 2 s after the probe sees the gate | Torn at 1067 / 1056 / 2018 ms. The probe sees the gate ~0.35 s after it mounts, so the early clicks are held to 1.4 s from mount, and the late click is immediate |
| Phone, 4× CPU, instant tap, long frames relative to the tear (3 runs) | The large stalls (480–680 ms and ~300 ms, from the card canvas starting up) all fall **before** the tear, while the gate is still up and its compositor animations keep running. After the tear: at most 117 ms, mostly 50–84 ms |
| Phone, scenes probe, instant tap (2 runs) | Intro 50.4 fps in one run. The other averaged 23.8 with one 1.37 s gap. That probe's intro window starts at the tap, so it includes the 1.4 s hold; the long-frame timing above shows the big stalls land before the tear |
| Type-check, lint | Pass |
