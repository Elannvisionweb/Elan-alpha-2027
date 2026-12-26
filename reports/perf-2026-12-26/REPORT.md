# Loading & curtain pass — 2026-12-26

Baseline: `abc004a` (built in a worktree at `D:/elan-tmp/base`). Candidate: the working tree (uncommitted).
Every number below is a production build served like Cloudflare Pages (`scripts/serve-dist.mjs`: `_headers` + CSP on),
headless Chrome on this laptop's Intel UHD 770 unless marked, the Enter button **clicked/tapped** (pressing the Enter
*key* also triggers "skip intro" and measures the short intro), baseline and candidate **alternated** run by run.
Medians (3 runs; 4G/no-GPU 2 runs). Raw data: `matrix-*.json` here; harness: `scripts/perf-matrix.mjs`.

## Results

| Profile | Enter → curtain starts opening | Curtain held past its designed beats | Longest frozen frame after Enter | Bytes downloaded |
|---|---|---|---|---|
| Desktop GPU (RTX, high) | 4.28 s → **3.62 s** | 1.53 s → **0 s** | 2.27 s → **0.25 s** | 14.1 → **12.0 MB** |
| Intel UHD, low tier | 5.02 s → **3.83 s** | 2.22 s → **0.25 s** | 2.21 s → **0.34 s** | 10.4 → **8.3 MB** |
| Intel UHD, medium tier | 5.74 s → **4.55 s** | 2.75 s → **0.88 s** | 2.51 s → **0.32 s** | 13.7 → **11.5 MB** |
| Phone, 4× CPU | 6.55 s → **4.98 s** | 2.44 s → **1.16 s** | 3.18 s → **0.69 s** | 10.4 → **8.3 MB** |
| Phone, 4× CPU, fast 4G | 10.5 s → **9.2 s** | 6.8 s → **5.3 s** | 1.18 s → **0.64 s** | 10.4 → **8.3 MB** |
| Phone, 4× CPU, slow 4G | 37.2 s → **3.7 s** (flat stage) | 33.5 s → **0 s** | 0.86 s → **0.03 s** | 7.2 → **2.9 MB** |
| No GPU (SwiftShader) | 3.68 s → 3.69 s (flat stage, both) | 0 → 0 | same | same |

- The curtain's own opening is unchanged and smooth everywhere: no frame over 50 ms during it on any GPU profile, and
  **zero shader compiles** during it (counted by hooking `linkProgram`).
- Time on the ticket stays responsive: the longest frame at the gate is 100–130 ms on desktop/UHD, ~330 ms on a 4×
  phone; a press lands in ≤ 42 ms (it was idle before because nothing ran there).
- 0 console errors and 0 CSP violations in every run.
- "Held past its designed beats" is how long the closed curtain waits after the spot, press and announcement have
  played. The 2.2–3.2 s freeze in the baseline also made GSAP's clock jump, so on slow PCs those beats were
  **skipped**; they now play as designed. That is why "Enter → open" shrinks less than the freeze did: ~1 s of the
  designed intro is now actually seen.

## Root causes (measured)

1. **Synchronous WebGL calls waiting behind the GPU process.** After the press, three's `compileAsync` queued ~80
   shaders, then asked each one `COMPLETION_STATUS` every 10 ms: 461 synchronous round trips, 1.15 s of main thread,
   up to 381 ms for one, because the GPU process was busy translating the very shaders it was being asked about. The
   first `getExtension` (anisotropy) waited 390 ms the same way.
2. **The environment map's pre-filter (PMREM) ran inside the compile.** three runs it lazily when it meets the first
   material using the HDR, and draws straight away: its GGX/equirect shaders blocked ~950 ms behind the batch. (three
   r186's own `compileEquirectangularShader()` doesn't help: it compiles on an empty geometry, but the real draw's
   plane meshes carry normals, a different program.)
3. **The post-processing passes compile on their first frame** and draw at once (bloom's luminance pass 350–440 ms).
4. **The stage mounted only at the press**, then React rendered the whole 3D tree in one 410 ms block.
5. **Bringing the canvas back on screen** (450–770 ms on the UHD) happened on the critical path, after the stage was ready.
6. **Slow lines were judged on ~200 KB** of entry files ("too little to judge"), so slow 4G got the 3D stage and its
   10 MB, and opened after ~37–55 s.
7. **Cloudflare doesn't compress `.glb`**, and meshopt-packed geometry is designed to be gzipped afterwards.

## What changed (all visually identical)

| File | Change |
|---|---|
| `src/three/compile.ts` (new) | `compileQuiet` (three's compileAsync without the blocking polls: fence first, then one `isReady` per check), `askExtensions`, `gpuFence` (moved here) |
| `src/three/StageScene.tsx` | Warm-up reordered so nothing synchronous runs while a compile batch is in flight: extensions asked at canvas creation; post stack held and **dry-run compiled** (`compilePost`: `gl.render` swapped for `gl.compile`, so each pass compiles exactly what it will draw); PMREM shaders compiled ahead on PMREM's real plane geometry (`compilePmrem`), then the pre-filter baked on its own (`bakeEnvironments`); texture uploads wait for the batch to drain; one step per frame; the world mounts as a React transition in slices (`Sliced`); a warm-up under way when Enter is pressed queues no new GPU work for 900 ms, so the tear plays |
| `src/components/Loader.tsx` | The stage mounts and warms up **behind the ticket** once the Enter button has slid in and the stage's files are in (otherwise at the press, as before); `gate:shown` / `enter:click` marks |
| `src/components/HeroBridge.tsx` | The canvas comes back on screen 200 ms after the intro starts, as the loader fades on black, so its costly first frame falls on black instead of on the critical path; a stage ready behind the gate hands over once the house is dark |
| `src/components/Hero.tsx` | A stage warmed behind the gate rests (frameloop off) until the intro; flat stage when the line is slow |
| `src/three/loads.ts` (new) | Counts files in flight through three's loading manager (`stageFilesIn`); cancels them if the flat stage is chosen |
| `src/three/packed.ts`, `packedList.ts` (new), `vite.config.ts` | Models fetched as build-written `.gz` copies and unpacked by the browser's `DecompressionStream`: byte-identical files, −2.1 MB on the landing; originals kept as fallback |
| `vite.config.ts` | Draco: three's default decoder URLs point at `public/draco`, so the five duplicate decoders (~1.3 MB) are no longer copied into `dist/_app` |
| `src/lib/device.ts`, `src/pages/homeLoad.ts`, `src/lib/store.ts` | `slowLineNow()`: the line measured again once the loader's ~2 MB are in, before the stage mounts |
| `src/explore/ExploreMode.tsx`, `src/campus/three/FestNight.tsx` | Explore's warm-up uses `compileQuiet`; the campus kit is fetched packed |

Tooling (new): `scripts/serve-dist.mjs`, `scripts/perf-matrix.mjs`, `scripts/verify-site.mjs`.

## Visual parity

- **Shader-level, exact:** every program linked over a full visit (name + source hash) is identical between baseline
  and candidate, and linked the same number of times: 162/130 unique on low, 179/144 on high, with 0 differences.
- **Pixels:** `parity-baseline-vs-new.jpg` shows the same moments from the curtain opening (left baseline, right new).
  Mean differences are 0.6–6/255, all from animated bulbs, screens and dust. The one visible difference is
  intentional: at the opening's first frame the new build still shows "Ladies & Gentlemen" fading. By design the
  curtain starts parting 2.0 s into the intro while the announcement fades until 2.3 s. The baseline never showed
  that overlap, because it held the curtain ~2 s too long.
- No tier setting, texture size, effect, curve or timing was changed.

## Every page (production build, CSP on)

`verify-results.txt`: **95/95 checks pass** on desktop and phone. Covered: every route's content; the SparkX link;
the Unstop links (competitions, accommodation 1873410, CA program); tobacco rules; workshops and coordinators;
page-scoped footer phones; `/events` and `/sponsors` showing not-found; `/about` → `/contact`; the home gate →
curtain → landing → aftermovie (YouTube-nocookie player mounts under CSP); the campus map (Draco from `/draco/`);
zero `campus-3d`/Draco requests on `/`; sitemap/robots; theme name absent from all shipped files; CSP intact.
The baseline build fails one check (duplicate Draco decoders), as expected.

## Robustness

- **WebGL context loss** forced after the opening and while warming behind the gate: both fall back to the flat
  stage, the intro completes, no errors.
- **Memory soak** home ↔ campus map ×3 through in-app links: live WebGL contexts stay 2/1, no leaks; heap settles at
  ~75 MB, the same on baseline.
- **No GPU:** flat landing on both builds, unchanged.
- `useFrame` callbacks: no per-frame allocations found.

## Tried and not kept

- **Mounting the stage as soon as the hero assets are in** (before the gate): the gate itself appeared ~0.5 s later. Reverted.
- **Preloading the 3D chunk from `index.html`**: the HTML is shared by every route, and on slow lines the flat-stage
  decision comes after the download. Not done.
- **KTX2/UASTC textures**: ~4–5× less GPU memory, but a 2k texture is ~4 MB against ~0.15 MB as WebP, a large
  first-visit regression on the phones and 4G this pass is for. Not done.
- **Factoring MidwayCurtain's vertex maths**: ~30k evaluations a frame; not measurable. Not done.

## Optional, not applied

- On very slow CPUs (6× throttle) the remaining long frames are three generating shader source for the compile
  batch (~0.5–0.8 s at 4×). They now fall in the closed-curtain stretch, where visible animation runs on the
  compositor. Splitting the batch over frames would trim them; it adds complexity for a small visible gain.
- Fast-4G phones are bound by bytes (~8.3 MB). Smaller transfers would need lossy texture changes, which this pass
  ruled out.

## Needs a real device

The 6× phone profile was too noisy on this machine (background Chrome/OneDrive) for firm numbers. Worth checking by hand:
1. A budget Android over USB: `chrome://inspect`, open the site, then the Performance panel. Record from the ticket
   through the curtain opening; look for the `gate:shown`, `enter:click`, `stage:*` and `intro:open` marks.
2. An iPhone with Safari's Web Inspector (Develop menu): confirm the curtain opens and the stage draws.
   `DecompressionStream` needs iOS 16.4+; older devices load the original models.
3. This laptop's Chrome on the RTX 4070 vs the Intel UHD (Windows Graphics settings).
