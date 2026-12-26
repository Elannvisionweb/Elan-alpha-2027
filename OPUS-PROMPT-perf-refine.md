# Brief 2: refine the loading pass, then go after frame rate everywhere after the curtain opens

Project: Elan & nVision 2027 site, `C:\Users\preet\OneDrive\Desktop\ELAN\ALPHA draft 2`, branch `main`.
Start from commit `9363c7e` or later. Pass 1 landed in `0771546` (tooling), `c1ab9ca` (code) and `9363c7e` (report).

## Goals, in priority order

1. **Prove pass 1 holds in the real world.** Check it on Cloudflare Pages and real low-end devices, not only on
   throttled desktop Chrome. Fix whatever doesn't hold.
2. **Steady frame rate after the curtain opens.** This covers the scroll scenes on the home page, the card and the cast,
   explore (walk) mode, `/campus-map` and the competitions page. Pass 1 measured the opening only.
3. **Trim what pass 1 left** on very slow CPUs and on byte-bound phones.

## The rule that beats every other

Visuals, animation and 3D effects stay the same or get better on every tier. Don't lower resolution, DPR caps,
texture sizes, shadow maps, post effects, particle counts, model detail or animation timing. Don't make a tier
"lighter" by removing things. A change is lossless only if the shader-program set and the pixels prove it
(see Verification).

Keep `SPONSORS_ENABLED=false`, `EVENTS_ENABLED=false`, `SOUND_ENABLED=false` and `THEME_REVEALED=false`. Don't leak
the theme name in any shipped file. Keep the CSP in `public/_headers`, and update it for any new origin.
**Don't commit or push without asking me after you report.** If I say commit, do it on main, with no branches and no
stash.

## Read first

- `reports/perf-2026-12-26/REPORT.md` has pass 1's results, root causes, what was tried and rejected, and why.
- `OPUS-PROMPT-perf-loading.md` is the first brief. Its "measured facts" and "corrections" sections still apply.
- The memory file `project_loading_pass.md` and `project_smoothness_pass.md` describe the frame governor, `frameHold`
  and `Sanitize.ts`.
- Core files:
  - `src/three/StageScene.tsx`: FirstFrame steps, `Sliced`, `tearing`, `holdPost`/`compilePost`, `compilePmrem`.
  - `src/three/compile.ts`: `gpuFence`, `askExtensions`, `compileQuiet`.
  - `src/three/packed.ts` and `packedList.ts`: gzipped GLBs via DecompressionStream.
  - `src/three/loads.ts`: `stageFilesIn`, abort on `lineSlow`.
  - `src/components/Loader.tsx`, `Hero.tsx` and `HeroBridge.tsx`.

### Don't redo these (measured in pass 1)

- **Mounting the stage before the gate shows:** the gate appears about 0.5 s late.
- **Preloading the 3D chunk from `index.html`:** that HTML is shared by every route, and it breaks the slow-line choice.
- **KTX2/UASTC:** about 4 MB per 2k texture against about 0.15 MB as WebP. That's a first-visit regression.
- **Curtain vertex maths:** no measurable gain.
- **Pressing the Enter KEY in a benchmark:** it also fires the skip-intro listener. Click or tap `.gate__enter`.
- **The models already use meshopt + quantization + WebP.** Further byte cuts on them would be lossy.
- **The HDR** (`circus_arena_512.hdr`, 427 KB) only gzips to 374 KB. It isn't worth packing.

## Where pass 1 stands (recheck of `9363c7e`, 2026-12-26, 3 runs, medians, A = before pass 1)

| Profile | Enter → curtain open | Curtain held past design | Worst frame, closed curtain | Bytes |
|---|---|---|---|---|
| desk-high | 5365 → 3998 ms | 2039 → 244 ms | 2946 → 346 ms | 14.1 → 12.0 MB |
| uhd-low | 5949 → 4824 ms | 2840 → 1076 ms | 2642 → 471 ms | 10.4 → 8.3 MB |
| uhd-med | 6949 → 5336 ms | 3517 → 1588 ms | 3025 → 475 ms | 13.7 → 11.5 MB |
| phone4x | 7805 → 6438 ms | 3447 → 2837 ms | 3763 → 879 ms | 10.4 → 8.3 MB |
| fast4g-phone | 11.7 → 10.6 s | 8.0 → 6.4 s | 1554 → 912 ms | 10.4 → 8.3 MB |

The opening itself is clean on both builds: no frames over 50 ms and 0 shader links. There were 0 errors and 0 CSP
violations, and `verify-site` passed 95/95.

This machine was busier during the recheck than during pass 1. Both builds ran slower, so compare A with B, not with
the pass 1 report. The curtain is still held for 1–3 s past its design on the UHD and the phone. That is the
remaining headroom.

## Phase 0: baseline on the current build

```
npm run build
node scripts/verify-site.mjs dist shots/verify       # must stay 95/95
node scripts/perf-matrix.mjs --a dist --runs 5 --profiles desk-high,uhd-low,uhd-med,phone4x,fast4g-phone,slow4g-phone
```

Close other Chrome windows and pause OneDrive first. On this machine the 6× phone profile is noise otherwise. Keep a
copy of the current `dist` as the A build for every A/B.

## Phase 1: does pass 1 hold in production

1. **Cloudflare Pages preview deploy.** Ask me first: it publishes. Check:
   - `/models/*.glb.gz` arrives as the raw gzip body. It must have no `Content-Encoding: gzip`. If the edge adds one,
     the browser inflates it first, `DecompressionStream` throws, and `packed.ts` falls back to a second full download.
     If that happens, fix it with `_headers` or by renaming the files, for example to `.glbz`. Update `packedList`, the
     vite `packModels` plugin and `verify-site` together.
   - The cache headers apply to the `.gz` files.
   - The CSP has no violations.
   - `/draco/*` is served with the right wasm MIME type.
2. **Real devices**, with the steps in the report's "Needs a real device":
   - a budget Android over `chrome://inspect`;
   - an iPhone on Safari (iOS older than 16.4 has no `DecompressionStream`, so check the fallback path);
   - this laptop on the RTX 4070 and on the Intel UHD.

   Record the `gate:shown`, `enter:click`, `stage:*` and `intro:open` marks. If any device holds the curtain past its
   designed beats, find out why with a trace before changing code.
3. **Slow-line decision.** `slowLineNow()` runs once, after about 2 MB. Check that it never sends a fast line to the
   flat stage. Also check a mid-speed 3G that is judged fast but takes over 20 s for the stage files. If that case is
   real, add a time cap: if the stage files aren't in by a deadline, keep the flat stage. Don't fall back once the 3D
   stage has drawn.

## Phase 2: frame rate after the opening (the new main work)

Write `scripts/fps-tour.mjs`. Build it on the `perf-matrix` profiles and `serve-dist`. It should:

- open the home page, click through the gate and wait for `intro:open`;
- scroll through every home scene with Lenis-like wheel steps, enter explore mode and walk a fixed path for 20 s;
- visit `/campus-map` and orbit it, then visit `/competitions` and scroll each mode (rail, deck, flow, still);
- record per scene: frame times (p50/p95/p99), frames over 33 and 50 ms, Long Animation Frames with their scripts,
  `renderer.info` (calls, triangles, programs, textures), JS heap and live WebGL contexts;
- mark each scene with User Timing so a DevTools trace lines up.

Run it on uhd-low, uhd-med, phone4x and swiftshader. Find the worst scenes, then profile them with a Performance trace.
Look for:

- **New programs compiled mid-scroll:** any `linkProgram` after the opening is a hitch. Warm those materials during
  the closed-curtain stretch or behind the scene before it, using `compileQuiet`.
- **Textures uploaded on first view:** use `initTexture` ahead of time, in slices, never all in one frame.
- **Per-frame allocations, React re-renders driven by scroll, and GSAP or ScrollTrigger work on every frame.**
  Check `gsap-performance` (gsap skill).
- **Draw calls:** merge or instance repeated static meshes only if the pixels match.
- **Post-processing cost per tier:** merge passes into fewer EffectPasses if the output is identical.
- **Hidden canvases still rendering:** frameloop `demand`/`never` when a scene is off screen. The card's canvas, the
  stage behind HTML sections and campus-map leftovers are likely suspects.
- **Explore mode:** check the joker animation mixer cost, the walk-bounds checks and shadow updates. Use
  `shadow.autoUpdate=false` with manual updates if the light and casters are static.

## Phase 3: what pass 1 left

- **The gate now stutters (top priority in this phase).** Pass 1 moved the stage warm-up behind the ticket, and the
  ticket screen paid for it. Recheck of `9363c7e`, medians, A = before pass 1:

  | Profile | Worst frame at the gate | Frames over 50 ms at the gate | Click → tear starts |
  |---|---|---|---|
  | desk-high | 5 → 142 ms | 0 → 6 | 1 → 35 ms |
  | uhd-low | 5 → 138 ms | 0 → 4 | 0 → 16 ms |
  | phone4x | 4 → 396 ms | 0 → 7 | 2 → 42 ms |

  The ticket's slide-in and shine must look perfectly smooth. Find which warm-up slices cost the most with a trace
  over the gate stretch: the `Sliced` mount, `compilePost`, `compilePmrem`, `bakeEnvironments`, and texture upload.
  Then spread them out:
  - Use `requestIdleCallback` / `scheduler.yield` between slices.
  - Keep each slice under about 16 ms on uhd-low and under 50 ms on phone4x.
  - Pause warm-up during the ticket's own animations.

  The goal is the gate back at "worst frame under 50 ms, none over 50" on uhd-low, without giving back the
  Enter → open gain.
- **On a 4–6× CPU, three's shader source generation for the compile batch still makes 0.5–0.8 s frames.** They now
  fall in the closed-curtain stretch. Try splitting `warmSeen` into chunks of about 8–12 materials per frame, using
  `gl.compile` on sub-scenes. Keep it only if Enter → open and the hold past design both improve on phone4x, and the
  program set stays identical.
- **The small 128×128 cube render target allocated during the opening:** allocate it during warm-up instead.
- **Repeat visits:** confirm a second visit within the cache window makes 0 model requests (or 304s) and opens faster.
  Consider a tiny service worker only if it's measurably better and doesn't break the CSP or SPA routing. Ask before
  adding one.
- **The 240 oxlint warnings** are out of scope unless one hides a real bug.

## Verification (every change, before you report)

- `npx tsc -b`, `npx tsc -p tsconfig.app.json --noEmit`, `npm run build`, and `npx oxlint` with 0 errors and no new
  warnings.
- `verify-site` passes 95/95 or more. Add checks for anything new.
- The shader-program set over a full visit is identical to the A build, on low and high tiers. This is the `progset`
  probe in `shots/probes/`; recreate it if it's missing.
- Pixel parity: screenshots at fixed timestamps in each scene, A against B. Report the mean diff, and look at every
  frame that differs by more than 2/255.
- Run perf-matrix and fps-tour A/B with alternating runs, at least 5 runs per profile, and report medians.
- Context loss still falls back to the flat stage. Home ↔ campus-map soak: no context or heap growth.

## Report I want back

`reports/perf-<date>/REPORT.md`, written plainly. It should include:

- a before/after table per profile, for the opening and per scene;
- the root causes that were measured;
- each change with its proof that nothing looks different;
- what you tried and dropped, and why;
- what still needs a real device.

Then stop and ask before committing.
