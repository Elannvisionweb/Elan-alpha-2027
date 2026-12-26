# Brief: faster loading, shorter closed-curtain wait, higher FPS, works on low-end devices

You are working on the Elan & nVision 2027 site (Vite + React 19 + R3F/three.js, Cloudflare Pages). `HEAD` is `abc004a`. `vite.config.ts` has an **uncommitted** change, `dracoDefaultsToPublic()`, which stops Vite from copying three's five Draco decoders (~1.3 MB) into `dist/_app`. Keep it, check that it works, and don't write it again.

## Goals, in priority order
1. **The wait after Enter.** Shorten the time from the Enter press until the curtain starts to part. The goal is that visitors almost never see "Preparing the stage…" (it shows after 300 ms).
2. **First load.** Shorten the time until the gate (the ticket) can be pressed, on fast and on slow lines.
3. **Smoothness.** The curtain should open and every scene should run at a steady frame rate, with no frame over 50 ms during the opening on the Intel UHD at the low tier.
4. **Low-end devices.** Budget Android phones, older iPhones, Intel UHD/Iris and AMD integrated laptops, 4 GB / 4-core machines: no black screens, freezes, context losses or wrong fallbacks.
5. **Every page.** Test every live page in the production build and confirm nothing broke.

## The rule that beats every other: visuals stay the same or get better, never worse
- On every tier (high, medium, low), keep exactly: the look, motion curves, animation timing, the drape silhouette and folds (`SX`/`SY`), lighting, shadows, bloom, sharpen, FXAA/SMAA, fog, dust, the damask, texture sharpness, the card's MSAA and DPR, and every choreographed beat (tear, spot, announcement, opening, flights, throws).
- **"Better" is allowed** when it costs nothing extra. The usual way: a speed win lets the FrameGovernor hold a higher resolution, or skip a step-down it takes today. Report it when that happens. **Do not raise or lower any tier's default settings** in `qualitySettings` / `detectQuality()`.
- Prove parity. For every change that touches rendering, take pixel-diff screenshots before and after (`?dpr=1`, fixed time where the shader allows it). If a change shows any visible difference, revert it and list it under "Optional, not applied".
- "Same visuals" also covers timing. Don't shorten or skip the tear, the spot, the announcement or the opening. If loading gets faster, the closed curtain simply stops waiting on the stage. The designed intro beats stay.

## Read these first (the history matters, because several "obvious" fixes were already tried and measured)
- Code: `src/main.tsx`, `src/pages/homeLoad.ts`, `src/lib/assets.ts`, `src/components/Loader.tsx` (+ `loader.css`), `src/components/HeroBridge.tsx` + `bridge.css`, `src/components/Hero.tsx` (release, waiters, the 4 s `stageSettled` safety timer), `src/three/StageScene.tsx` (`preloadStageTextures`, `FirstFrame`, `warmSeen`/`warmAll`/`warmInside`, `drawBatch`/`drawLive`, `gpuFence`, `Warmup`, the card canvas around lines 900–960, `FrameGovernor`, context-loss handler), `src/three/frameHold.ts`, `src/three/bitmapTexture.ts`, `src/three/show/MidwayCurtain.tsx`, `src/lib/device.ts`, `src/lib/evict.ts`, `src/lib/curtainStill.ts`, `public/_headers`, `vite.config.ts`.
- Commits: `0b6e0be` (loader pass, performance marks), `abdc7a5` / `e4fd3d0` / `624ad36` (GPU fences, inside + card finished under the closed picture, `.is-uncovered`), `58e3f6b` (slow-line flat stage), `6997450` (phone watchdog), `375af52` (boot watchdog + CSP hashes), `4e75f41` (NaN sanitising).
- Project memory notes: smoothness pass, audit + CSP, dark circus, player Joker.

### Measured facts. Don't repeat these experiments unless you change the conditions that made them fail.
- **Mounting the stage at the gate** made the Enter press wait 1.3–3 s to tear the ticket, because mount (~0.9 s) and compile (~2.2 s desktop, ~3.5 s on a 4× phone) were single main-thread blocks. That is why the stage is held (`stageHeld`) until the press.
- **On ANGLE/D3D11 a shader finishes compiling at its first draw, on the GPU process.** While it does, everything freezes, CSS/compositor animations included. `compileAsync` alone is not a warm-up. A warm-up counts only once a `gpuFence` signals.
- **A fully opaque layer over the canvas takes the canvas out of the compositor.** Bringing it back costs one frame of 450–770 ms on the UHD. `.is-uncovered` (opacity 0.995) plus the adaptive 2–8 rAF wait in HeroBridge exist to absorb that frame. **Don't remove them.** You may only shorten them when a trace shows the long frame is gone.
- Drawing the inside's first draws **during** the opening froze it for 0.5–3 s on medium/high. **Opening before the card's compile finished** stalled the opening, because both contexts share the GPU process. **Mounting the card canvas at the click** delayed `stage:drawn`.
- Deferring the tent's inside assets under one Suspense made React 19 waterfall them (~6 s), and the warm-up moved onto the landing (100–150 ms frames). Reverted.
- Putting tent lights on `LAYER.inside` saved 150–360 ms of cold compile but cost +100 ms (desktop) / +650 ms (phone) on the inside submit. Net loss.
- The show has about 155 shader programs; about half belong only to the inside. The first-visit gate floor is the driver compiling Scene 0 (~2.2 s desktop cold). Repeat visits take ~2.3–2.6 s thanks to Chrome's program cache.
- Frame timing must use `document.timeline.currentTime`, not `performance.now()`. Call `holdFrames(ms)` before known one-off work, or the governor caps resolution for the whole visit.
- Never use document-level `:has()` rules, `textContent =` animation, or animated `text-shadow` (they caused ~400-element restyles and per-frame layouts).
- Cloudflare does not compress `.glb` / `.hdr` / octet-stream.
- Benchmarks on this laptop swing ±50% between runs (OneDrive sync, other apps). **Compare only against a baseline build served side by side, alternating runs.** Make it with a temporary `git worktree` at `abc004a` with `node_modules` junctioned in; remove the junction with `rmdir` before `git worktree remove`. Headless Chrome without `--force_high_performance_gpu` runs on the Intel UHD 770 at the low tier, which makes a good low-end proxy. Force a tier with `?quality=`. Pin resolution with `?dpr=1`.

### Corrections to an earlier brief (another model wrote these items; they are wrong or risky)
- "Remove the 2–8 rAF frames, the 0.45 s fade and Hero's two rAFs": these are measured fixes (see above). Keep them unless a trace proves them redundant.
- "Don't block the curtain on CardCanvas": blocking was measured to be necessary. The fix is to finish the card **earlier**, not to stop waiting for it (idea B below).
- "KTX2 UASTC is near-lossless, so use it everywhere": UASTC uses ~4–5× less VRAM than WebP, but its **download** is often 10–30× larger (a 2k texture is ~4 MB UASTC vs ~0.15 MB WebP). ETC1S is small but visibly lossy. Treat KTX2 only as a measured experiment (Phase 3).
- "Factor the 3 `shape()` calls in MidwayCurtain's vertex shader": that is ~30k evaluations per frame for a 150×64 grid, which no GPU notices. Measure with GPU timer queries before touching it. If the curtain costs anything, the fragment stage is the more likely place.
- Draco is already handled by the uncommitted `vite.config.ts` change. Just verify it.

## Phase 0: instrument first, then take a baseline
1. Extend the existing performance marks with: `gate:shown`, `gate:interactive`, `enter:click`, `stage:mount-start`, `stage:mount-end`, the existing `stage:*` and `card:*` marks, `bridge:uncovered`, `bridge:fade`, `intro:open`, `curtain:open-start`, `curtain:open-end`. Also add a dev-only (`?perf=1`) overlay or console dump that:
   - records **Long Animation Frames** (`PerformanceObserver({type:'long-animation-frame'})`, which attributes each frame to scripts),
   - counts **programs and textures created while the curtain goes 0→1** (`renderer.info.programs.length`, `info.memory.textures`). The target is **0**: any compile or upload during the opening is a stall waiting to happen.
   - records per-pass GPU time with `EXT_disjoint_timer_query_webgl2` where available.

   None of this may ship to production builds or change rendering.
2. Write (or extend from `scripts/perf.mjs`, `loader-test.mjs`, `stage-probe.mjs`, `land-probe.mjs`, `routes-test.mjs`) one Playwright/CDP harness, `scripts/perf-matrix.mjs`. It serves `dist/` with `public/_headers` applied (CSP active) and runs the profiles **alternating baseline/candidate, at least 5 runs each, reporting medians and p90**:
   - desktop high (`--force_high_performance_gpu`), cold and warm cache
   - Intel UHD low (default headless) and `?quality=medium`
   - 4× CPU and 6× CPU throttle with a mobile viewport plus touch
   - Fast 4G and Slow 4G (check that `slowLine()` → flat stage works and nothing hangs)
   - no GPU / SwiftShader (static landing, flat campus map)
   - one ANGLE/Vulkan run (`--use-angle=vulkan`) for the NaN sanitising path
3. Record a baseline table before changing anything. Every later claim must point to a row in it.

## Phase 1: the closed-curtain wait (the main event)
The order is: understand the critical path, then move work off it into time the visitor doesn't notice (the gate, before they press) or the GPU doesn't feel (fence-paced). **Every idea below is a hypothesis.** Build it, measure it against the baseline, keep it only if it wins, and record the result (kept or reverted) in the report.

**A. Use the gate's idle time without hurting the press.** Visitors usually spend a second or more on the ticket before pressing. Work in tiny slices during that time, never in blocks:
- Have models parsed, textures decoded (`bitmapTexture.ts` already decodes off-thread) and the stage's React tree ready to mount before the press, without mounting the canvas.
- Try mounting the stage **time-sliced** under a `startTransition` / Suspense boundary during the gate, and **splitting `compileAsync` into chunks** of N programs per idle slice (`requestIdleCallback` with a deadline). Pause everything the instant the press comes, until the tear's compositor animation has its frames, then resume.
- **Go/no-go:** press-to-tear latency stays the same as baseline (INP < 100 ms, no LoAF > 50 ms in the 600 ms after the press), and no gate animation frame exceeds 50 ms on the UHD or the 4× phone. On D3D, remember that GPU-process stalls freeze CSS too, so a chunk must be small in **GPU** time, not just main-thread time.

**B. Finish the card canvas before it is needed.** Mounting it at the click was worse. Try mounting and compiling it **during gate idle** (it is small), or right after `stage:compiled` on a fence-paced schedule. Keep the same MSAA, DPR and look. Measure `cardReady` relative to `sceneReady`; the goal is that the card is never what the bridge waits for.

**C. Fence-paced warm-ups.** Today the inside's first draws go 2 objects per batch inside `WARM_BUDGET` without waiting for the GPU, so the GPU process builds a backlog and then stalls in one long block. Try **draw 1–2 programs → `gpuFence` → wait for it to signal → next**, so every stall is bounded. If each stall stays under ~30 ms on the UHD, test whether the **inside warm-up can then run after the opening**, during `showStill()` idle on the landing (like ExploreWarm), with the first move into the tent gated on it (that gate already exists: `stageSettled`). That would take the whole inside off the closed-curtain wait. Keep it only if no landing frame exceeds 50 ms and a visitor who scrolls immediately waits no longer than today.

**D. Fewer unique shader programs, same pixels.** Dump `renderer.info.programs` (cacheKey, material type, defines, light counts) and find programs that are **duplicates of the same look**: `onBeforeCompile` without `customProgramCacheKey`, defines or parameters that differ but don't change output, the same material cloned per mesh with different static params, and zoned-light variants. One experiment: give the inside and outside the **same light count**, with lights zeroed instead of hidden, so each lit material needs one program instead of two. Measure the compile saved against the extra per-fragment cost on the UHD. Every merge must pass the pixel diff.

**E. Time-boxed spike (≤ 1 hour, adopt only if proven): pre-warm Chrome's GPU program cache from a worker.** Create an `OffscreenCanvas` WebGL2 context in a Web Worker during the gate and compile the **exact** shader sources the main renderer will request. Capture those sources from a real run and key them by renderer capabilities. Then measure whether the main context's compile becomes a cache hit. It is unverified whether Chrome shares its program cache across contexts and threads, so measure and report either way. Drop it if it doesn't clearly win, or if it causes GPU-process stalls during the gate.

**F. Start the network earlier.** Check the live site's response headers: Cloudflare Pages auto-generates `Link` headers from `<link rel=modulepreload>` and sends them as Early Hints. Make sure that on `/` the critical items are hinted and prioritised: three-vendor, StageScene, `midway.glb`, the curtain still for the screen's shape, the fonts the loader shows. Other routes must not get the 3D chunks hinted. Use `fetchpriority` where it helps. If you need a header rule, generate it at build time with hashed names into `dist/_headers`. Keep the CSP intact and watch the reported problem of one giant `Link` header.

**G. The bridge handoff.** Keep `.is-uncovered` and the adaptive wait. Trace it: if the long compositor frame now lands during the uncovered hold on every profile, the hold can't be shortened further. If a cheaper way appears to keep the canvas composited (for example uncovering earlier, during the announcement, at the right moment), test it on the UHD at medium as well as low.

**H. Skip invisible work while the curtain is fully closed.** After `sceneReady` the live curtain covers everything, so skip the midway passes while `curtain ≤ 0.001` (keep the materials warm so the first opening frame never compiles). Check that this doesn't change the first opening frame (pixel diff at curtain = 0.02).

## Phase 2: frame rate in the opening and every scene (lossless only)
- Use the Phase 0 counters to ensure **zero compiles and zero texture uploads from curtain 0→1 and during every scene move**. Anything found goes into a warm-up with `holdFrames`.
- Hunt for per-frame allocations in `useFrame` (`new Vector3/Color/Matrix4`, closures, arrays). Look for static objects without `matrixAutoUpdate = false` / `matrixWorldAutoUpdate`, repeated meshes that could be `InstancedMesh` (separate meshes are fine where a custom attribute was needed; that once lost the context), and loops still running for off-zone, off-screen or hidden objects: `TitleSign`, `RoadProps`, `Fairground`, `Pronite`, `Sideshow`, `ExploreWorld`, `Kiosk`, `Aftermovie`, the inside show. Pause these by zone, visibility and `document.hidden`.
- DOM during the opening: no layout or style work from HomeBelow, ScrollTrigger refreshes or font swaps while the curtain opens (check fonts are preloaded in `lib/assets.ts`).
- MidwayCurtain: profile the fragment stage with timer queries first. Only replace `discard` with an equivalent bound where the edge is pixel-identical. Analytic normals are acceptable only if pixel-identical.
- Look for redundant state changes and render-target switches in the post chain. Keep every pass.

## Phase 3: bytes, bundle, memory (lossless only)
- Verify the Draco change: no `draco_*` files in `dist/_app`, the campus map still decodes, and **zero `campus-3d/*` or campus model requests on `/`**.
- Run a bundle audit (`rollup-plugin-visualizer` or `vite build --mode analyze`, not left in the build). Find anything in three-vendor or StageScene that `/` doesn't need before the curtain opens, and anything other routes pull in by accident.
- Assets: `midway.glb`'s embedded WebPs, `joker-player.glb`, medallions, curtains, cards, the 512 HDR. Look for duplicate texture objects, missing `dispose`, oversized-for-display maps, and missing mipmaps. Uncompressed `.glb` / `.hdr` count fully against slow lines; report the real transfer sizes and any lossless repack.
- **KTX2 experiment:** for the 3–5 biggest-VRAM textures, compare WebP against UASTC+zstd and ETC1S. Report download size, VRAM, upload time on the UHD, and the pixel diff. Adopt only where the pixel diff passes **and** the first-visit transfer on Slow 4G doesn't grow, or keep it for high/fast-line only. The transcoder needs `'wasm-unsafe-eval'` (already in the CSP); check it.
- Optional, report only: a service worker that caches `/models` and `/assets` for instant repeat visits, with its costs and risks.

## Phase 4: low-end robustness (no quality changes)
- Context loss: force `WEBGL_lose_context` mid-landing, mid-opening and in Explore on every tier, and confirm recovery or a clean fallback (never a black screen). Do the same on the campus map.
- Check `detectQuality()`, the 7-day `elan-tier-cap-v1`, `slowLine()`, `hasFastWebGL()`, the phone watchdog (`6997450`) and the 20 s boot watchdog for false fallbacks on 4 GB / 4-core profiles and Slow 4G, and for **true** fallbacks with no GPU.
- Safari/iOS: check feature use (`fenceSync`, `KHR_parallel_shader_compile`, `OffscreenCanvas`, `requestIdleCallback`, LoAF). Every new API needs a fallback that behaves like today.
- Memory soak: `/` ↔ `/campus-map` ↔ Explore three times. Confirm the WebGL context count returns to baseline and the heap doesn't climb, and that `evict.ts` still clears landing caches on low memory.

## Phase 5: full production verification, every page
Run `npm run build`, serve `dist/` with `_headers` (CSP on), and test:
- `/`: gate → Enter → tear → spot + announcement → opening → Scene 0 → Scene 1 → acts and thrown card (rounded corners, `8bb7207`) → HomeInfo cards → Aftermovie (cover, lazy player, 3-2-1 leader, youtube-nocookie under CSP) → DarkRoom → Explore (keyboard and touch) → "Home" link skipping the 3D (`b5b26d9`). Also replay, return visit, `?stage=flat|3d`, and reduced motion.
- `/competitions` (Cultural, Technical, LitSoc entries, Unstop links, SparkX `https://stemlearn.ai/sparkx-iit-hyderabad/`, ₹25,000, page-scoped footer phones), `/workshops` (Dec/Jan tracks, posters, coordinators), `/accommodation` (Unstop `1873410`, tobacco rules, map iframe), `/ca-program` (Unstop link), `/contact`, `/campus-map` (3D plus 2D fallback), `/faq` if routed.
- `/events` and `/sponsors` → NotFound while disabled. `/about` behaves as it does today.
- `sitemap.xml`, `robots.txt`, manifest, OG tags and JSON-LD match live routes and **don't leak the theme name**.
- For every route: 0 console errors, 0 CSP violations, no failed requests, mobile and desktop screenshots. Run `scripts/routes-test.mjs` and update its expectations only where pages changed deliberately.
- Visual parity: pixel-diff before/after at curtain 0, 0.25, 0.55, 0.85 and 1.0, Scene 0, Scene 1, thrown card, inside, Explore, Aftermovie and the campus map, on high and low. Explain any diff above noise, or revert the change behind it.

## Guardrails (don't break)
- Toggles: `SPONSORS_ENABLED = false`, `EVENTS_ENABLED = false`, `SOUND_ENABLED = false`, `THEME_REVEALED = false` (no theme name in head, OG, JSON-LD, manifest, sitemap).
- Keep: sunburst favicons + SEO (`c21e749`, `72ea1d6`), rounded thrown card (`8bb7207`), Dec/Jan workshops + coordinators (`d39129a`, `cc8dab0`), SparkX link (`abc004a`), accommodation link + tobacco rules (`98f0936`, `ebd131b`), CA link (`a63abcf`), page-scoped footer contacts (`b39b5db`), phone watchdog (`6997450`), slow-line flat stage (`58e3f6b`), boot watchdog (`375af52`), NaN sanitising (`4e75f41`).
- CSP in `public/_headers` (youtube-nocookie, i.ytimg.com, Google Maps, Cloudflare Insights, `'wasm-unsafe-eval'`, inline-script hashes from the build plugin): update it for any new origin, never loosen it.
- New stage textures go into `preloadStageTextures()`. New module-level preloads register `onEvictLanding`.
- If the bridge stills' look changes (it shouldn't), recapture `curtain-closed-*.webp`.
- Type-check with `npx tsc -p tsconfig.app.json --noEmit`, then `oxlint` (0 errors), then `npm run build`.
- **Don't commit or push** until I approve. Then commit in logical commits by area (instrumentation, loader/bridge, warm-up, runtime, assets, tests). Another agent may edit this folder, so check `git status` and `git log` before staging.

## Report I want back
1. The critical path from Enter to curtain open, per profile, as a timeline from the marks: what it was, what it is now, and what still dominates.
2. Each idea A–H and each Phase 2–4 item: kept or reverted, the measured numbers, and why.
3. A before/after table, alternating medians and p90, for every profile: gate interactive, Enter→tear latency, **Enter→curtain-open-start**, opening frame stats (median, p99, max, LoAF count > 50 ms), compiles/uploads during the opening (target 0), `/` transfer (JS and assets), VRAM estimate, console errors, CSP violations.
4. Visual-parity evidence: diff images and their max/mean pixel deltas.
5. Every page: pass/fail with screenshots.
6. "Optional, not applied": anything that would have changed the look or the timing, with its estimated gain.
7. What only a real device can confirm, with exact steps for me: a budget Android over `chrome://inspect` remote debugging, an iPhone in Safari Web Inspector, and this laptop's Chrome switched to the RTX 4070 vs the Intel UHD.
