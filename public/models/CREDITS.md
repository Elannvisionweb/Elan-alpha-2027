# 3D model credits

All models are from [Poly Haven](https://polyhaven.com) and released under **CC0** (public domain).
They were downloaded at 1k texture resolution and optimised with `@gltf-transform/cli`
(meshopt geometry compression, 512px WebP textures; chandelier and lantern decimated).

| File | Source asset | Author |
| --- | --- | --- |
| rockingchair.glb | [Rockingchair 01](https://polyhaven.com/a/Rockingchair_01) | Poly Haven |
| chandelier.glb | [Chandelier 03](https://polyhaven.com/a/Chandelier_03) | Poly Haven |
| lantern.glb | [Lantern 01](https://polyhaven.com/a/Lantern_01) | Poly Haven |
| ornate_mirror.glb | [Ornate Mirror 01](https://polyhaven.com/a/ornate_mirror_01) | Poly Haven |

Stage surfaces in `public/assets/stage/` (velour_velvet, black_walnut_veneer_01, marble_01) and the reflection
environment `public/hdri/circus_arena_1k.hdr` are also from Poly Haven, CC0. `scripts/build-stage-art.py` fetches them.
Since the dark-circus restyle only the velvet (the ring curtain) and the HDRI are still loaded; the walnut, marble and
carved-frieze files stay in the folder but the stage no longer requests them.

`public/fonts/rye.typeface.json` is generated from the Rye typeface (SIL Open Font License)
by `scripts/make-typeface.py`, for the extruded 3D title.

`carousel.glb` (the broken carousel), `props.glb` (the midway: ticket booth, popcorn cart, high-striker, cage wagon,
knife-thrower's wheel, crates), `audience.glb`, and the baked maps `public/assets/stage/carousel-ao.webp`, `props-ao.webp` and
`turntable-ao.webp`, were modelled and baked for this site in Blender from `scripts/blender/` (see the README's "Blender assets").
The tent canvas, ring floor, curb, tubs, signs and UV paint are drawn in code (`src/three/show/tentArt.ts`, `ringArt.ts`,
`Moments.tsx`). No third-party content.

The performers' 3D bodies (`public/models/cast/*.bin`) were generated from this project's own character drawings with
**Tencent Hunyuan3D-2mini** (Powered by Tencent Hunyuan), run locally, then rigged in Blender (`scripts/blender/cast3d.py`). Tencent claims no rights in the
output. Under the Tencent Hunyuan 3D 2.0 Community License the output may not be used or displayed outside its Territory, which excludes the European Union,
the United Kingdom and South Korea.

The midway (`src/three/show/Outside.tsx`: the tent's outer canvas and its shadow play, the festoons, the ground, the sky, the sideshow banners
and the COME BACK board), the acts' painted banners (`PaintedBanner.tsx`), the gate ticket (`src/components/gate.css`) and the playing card
(`cardArt.ts`) are drawn in code for this site. The banners and the shadow play use this project's own character art. No third-party content.
