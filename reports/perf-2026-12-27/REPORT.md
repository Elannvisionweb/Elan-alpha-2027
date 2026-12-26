# Refinement pass: smoother ticket screen, frame rate after the opening (2026-12-27)

Brief: `OPUS-PROMPT-perf-refine.md`. Compared with pass 1 (`9363c7e`, build saved as the A build). Nothing is committed.

## Results: final A/B (3 runs each, alternating, medians; A = pass 1, B = this pass)

| Profile | Worst frame at the ticket | Frames over 50 ms at the ticket | Enter → curtain opens | Curtain held past design | Worst closed-curtain frame |
|---|---|---|---|---|---|
| Desktop GPU | 192 → 204 ms | 7 → 6 | 4731 → **4649 ms** | 1025 → **472 ms** | 533 → **396 ms** |
| Intel UHD, low | 158 → **108 ms** | 6 → **3** | 5246 → **4844 ms** | 1411 → **569 ms** | 883 → **621 ms** |
| Intel UHD, medium | 175 → **112 ms** | 6 → **4** | 6901 → **6053 ms** | 3220 → **2232 ms** | 967 → **633 ms** |
| Phone, 4× CPU | 525 → 488 ms | 6 → 7 | 8423 → 8332 ms | 4637 → 4651 ms | 833 → 883 ms |
| Phone, fast 4G | 46 → 88 ms | 0 → 1 | 11.4 → 13.3 s (see below) | 7.7 → 9.4 s | 758 → 809 ms |
| Phone, medium 3G (new profile) | 42 → 46 ms | 0 → 0 | 21.1 → **14.5 s** | 17.4 → **10.9 s** | 742 → 567 ms |

- **The same shaders compile:** 130 unique programs, 162 links, on both tiers. No differences.
- **No errors anywhere:** 0 errors and 0 CSP violations in every run.
- **Bytes unchanged:** 8.3 MB on the phone, 12.0 MB on the desktop GPU. The medium-3G runs that fall back to the flat stage load 6.0 MB.
- **Run-to-run noise is large on this machine.** Your Chrome, OneDrive and the Antigravity IDE share the CPU and GPU. One full run had to be thrown away when a load spike made the phone profile take 30 s on both builds.
- **Fast 4G is mixed.** The three earlier runs of the settled code had it even (10.6 → 10.5 s, 11.1 → 11.2 s) or within noise. This run has it 1.9 s slower. That profile is bound by the network, so a check on a real phone over 4G is the honest test.
- **Medium 3G:** the new cap fired in 2 of 3 runs. In the third, the stage's files arrived and its warm-up began before the cap, so it opened in 3D at 22 s, as before.

## Root causes found (measured)

1. **Texture uploads while shaders were building.**
   - On the Intel UHD, one ticket-screen frame took 0.9 s, 0.8 s of it inside `texSubImage2D`. The uploads were issued while the GPU process was still linking shaders, and a fence on the command stream doesn't cover those parallel links.
   - Holding the uploads until every link finished made the ticket screen smoother, but opened the curtain about 0.5 s later on the tiers with the most shaders.
   - Pacing each upload behind its own fence cost a slow phone seconds under load.
   - Both were measured and dropped. The upload step is back to pass 1's, unchanged.
2. **The world committed in large blocks.**
   - Even as one React transition, the stage mounted in a few commits that each built several heavy pieces: the big top, house, turntable and title sign.
   - On the 4× phone that meant tasks of 375–520 ms at the ticket screen.
3. **The title sign's lettering.**
   - 189,588 vertices are extruded from static outlines in a single task: about 130 ms on the UHD, up to 500 ms on the 4× phone.
4. **After the opening, nothing new from this pass.**
   - The tour shows both builds alike.
   - The one draw-time shader rebuild comes from the frame governor stepping a GPU that can't hold 60 fps down to its "bare" post chain. That step is existing, intended behaviour.

## What changed (all visually identical)

- **`src/three/steps.tsx` (new), used in `StageScene.tsx` (World, Sliced):**
  - The world mounts one piece per commit, in tree order. The browser paints between pieces, and the warm-up mounts last.
  - Only while the ticket is up. From the press on (or when the stage mounts after it), everything left mounts at once, because the visitor is waiting on it. Stepping after the press measured 0.2–0.7 s slower.
  - The scene stays hidden while the pieces arrive.
- **`src/three/show/Zone.tsx`:** zones tag layers on their own frames 0 and 30. They now also re-tag as each later piece mounts into them.
- **`src/three/titleGeometry.ts` (new), used by `TitleSign.tsx`:**
  - The letters are extruded one per idle moment from the moment the stage's code arrives, during the loader, then joined.
  - The joined arrays are proven identical to a single extrusion: 0 differing values in position, normal and uv, and identical groups (`shots/probes/title-same.mts`).
  - A Web Worker version was built first and dropped. It added ~55 KB gzipped to every phone visit, and on a throttled phone it finished too late for the gate.
- **`src/components/Hero.tsx`: the medium-speed line cap.**
  - It applies 12 s of visible time after the press, if the stage's files still aren't in, nothing has drawn, and the warm-up hasn't started.
  - The flat stage is then shown and the downloads stop, the same path as a line measured slow.
  - The warm-up check was added after one run cancelled loads the warm-up was already using.
- **`src/three/StageScene.tsx`: warm-up marks.** Timing marks per warm-up step (`stage:post`, `stage:pmrem-compile`, `stage:pmrem`, `stage:batch`) for DevTools traces.
- **`scripts/fps-tour.mjs` (new): frame-rate tour.**
  - It covers the home acts, the sections below, walk mode, the campus map and competitions.
  - Per stretch it reports frame-time percentiles, long frames, shader links, texture uploads, draw calls a frame, and the scripts behind long animation frames.
- **`scripts/perf-matrix.mjs`:** adds the `mid3g-phone` profile (3 Mbps), and saves error text per run.

## Frame rate after the opening (fps-tour, 1 run each)

| Stretch | Intel UHD, medium A → B | 4× phone A → B |
|---|---|---|
| Home, idle | 21 → 17 ms median | 13 → 17 ms |
| Home, the acts | 21 → 21 ms | 17 → 17 ms |
| Sections below | 8 → 8 ms | 13 → 13 ms |
| Walk mode, moving | 13 → 13 ms | 13 → 17 ms |
| Campus map, orbit | 13 → 12 ms | 13 → 13 ms |
| Competitions, scroll | 4 → 4 ms | 4 → 4 ms |

Single runs, and the same within noise. Things seen on both builds:

- **About 4 s after the curtain opens, one long task (250 ms on the UHD, 400–500 ms on the 4× phone).** It is the main thread waiting on the GPU inside a draw, not script work. Not pinned down yet.
- **Walk mode:** ~70 texture updates a second. These are the walking character's bone texture (12×12 floats, normal for skinning) and an animated 720×405 screen at ~15 fps. Both are fine.
- **Entering walk mode:** 7–8 shaders link and there are frames up to ~330 ms on the 4× phone, under its "Opening the gates…" cover.
- **Campus map:** a 1–2 s task while it loads, under its loading screen.
- **Intel UHD, low:** when the frame governor runs out of resolution, its step to the bare post chain compiles one shader at draw time.

## Checks (final build)

- **Build:** `tsc -b`, `tsc -p tsconfig.app.json` and `npm run build` are OK. oxlint has 0 errors and 240 warnings, the same as before.
- **Pages:** `verify-site` passes 95/95.
- **Shader programs:** the program set is identical to pass 1 on both tiers.
- **Pixels:** the parity sheet (`shots/parity3/sheet.jpg`) has every piece in place, the title sign included. The differences are the cycling stage-light colours and curtain timing.
- **Context loss:** after the opening and behind the gate, both fall back to the flat stage with 0 errors.
- **Soak:** home ↔ campus-map ×3 holds the heap at 63–66 MB and live contexts at 2/1. No leak, and the title sign rebuilds fine on a revisit.

## Tried and dropped

- **Holding the texture uploads until every shader linked:** a smoother ticket screen, but the curtain opened later (above).
- **Pacing the uploads behind a fence per slice:** slower everywhere under load.
- **A Web Worker for the lettering:** bytes, and it finished late on slow phones.
- **Stepping the mount after the press:** a later opening.

## Not done, needs you or a real device

- **The brief's Phase 1:**
  - A Cloudflare Pages preview deploy, to confirm the `.gz` models arrive without `Content-Encoding`. It publishes, so it needs your go-ahead.
  - A real budget Android and an iPhone. iOS before 16.4 takes the fallback path.
  - This laptop's RTX 4070 vs its Intel UHD.
- **The ticket screen on the UHD is still above the brief's goal** of no frame over 50 ms (about 3 left, worst ~110 ms). What's left are single pieces: the big top, the turntable's procedural floor (`grain`), and the shader batch. Going further means moving procedural canvas and geometry generation off the main thread, which is a larger change.
- **The post-opening GPU wait** above needs a GPU trace on real hardware.
- **Repeat visits and a service worker:** not looked at in this pass.
