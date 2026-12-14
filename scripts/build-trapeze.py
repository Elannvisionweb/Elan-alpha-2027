"""
Cuts the fourth act's painting (the parrot-headed ringmistress on a trapeze, design-refs/cast/trapeze/trapeze-src.png)
into layers for its projection (src/three/show/Trapeze.tsx), the way scripts/build-layers.py does for the others.

She sits on the bar, so ropes, bar, body and cane are one piece ('main'); the parts that move on their own are the
head (parrot, top hat, feather) on the neck, the free arm on its shoulder, the outstretched leg (it pumps the swing)
and the hanging leg, each on its knee. Wherever a part lifts off, the body under it is inpainted from the paint
around it and shaded a little darker.

Also measured here: where the two ropes meet above the picture (the swing's pivot) and her centre of mass, so the
rig hangs with her weight under the pivot.

Outputs
  public/assets/cast/layers/trapeze/<layer>-{2048,1024}.webp and silhouette.webp
  src/three/show/castLayers.json  ->  "trapeze"
  shots/v4-cast/layers-trapeze.jpg

  python scripts/build-trapeze.py      (needs numpy, Pillow and opencv)
"""
import importlib.util
import json
import math
import os

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
spec = importlib.util.spec_from_file_location('build_layers', os.path.join(ROOT, 'scripts', 'build-layers.py'))
BL = importlib.util.module_from_spec(spec)
spec.loader.exec_module(BL)

ID = 'trapeze'
SRC = os.path.join(ROOT, 'design-refs', 'cast', 'trapeze', 'trapeze-src.png')
SIZES = [2048, 1024]
ORDER = ['main', 'dangleLeg', 'kickLeg', 'arm', 'head']
Z = {'main': 0.2, 'dangleLeg': 0.24, 'kickLeg': 0.28, 'arm': 0.12, 'head': 0.34}

OFF = (250, 280)  # the polygons below were drawn on a crop of the painting starting here


def P(pts):
    return [(x + OFF[0], y + OFF[1]) for x, y in pts]


# in the source painting's pixels (1414 x 2000)
PARTS = {
    'head': P([(40, 230), (90, 170), (80, 110), (110, 60), (150, 40), (200, 40), (225, 70), (220, 110), (290, 140), (300, 170),
               (295, 265), (262, 300), (250, 330), (246, 400), (234, 445), (216, 470), (200, 482), (150, 472), (100, 470),
               (64, 470), (80, 440), (86, 400), (80, 350), (95, 300), (70, 272), (40, 255)]),
    'arm': P([(55, 600), (70, 558), (110, 545), (142, 560), (152, 640), (162, 700), (186, 810), (192, 940), (186, 980), (192, 1040),
              (172, 1102), (138, 1102), (60, 1062), (28, 1032), (38, 1000), (108, 962), (128, 942), (108, 860), (84, 700), (55, 652)]),
    'kickLeg': P([(660, 688), (712, 704), (822, 758), (942, 818), (1062, 834), (1068, 852), (1012, 882), (910, 937), (893, 890),
                  (850, 852), (700, 792), (640, 772), (624, 746)]),
    'dangleLeg': P([(530, 880), (600, 868), (642, 870), (662, 930), (692, 1060), (702, 1150), (707, 1382), (690, 1388), (650, 1352),
                    (630, 1302), (618, 1252), (598, 1216), (608, 1180), (598, 1140), (574, 1050), (540, 962)]),
}
PIVOTS = {
    'neck': P([(200, 478)])[0],
    'shoulder': P([(108, 585)])[0],
    'kickKnee': P([(668, 735)])[0],
    'dangleKnee': P([(590, 892)])[0],
}
# the two ropes' upper runs, as painted (two points on each): where they meet is the swing's pivot
ROPE_L = ((642, 0), (500, 700))
ROPE_R = ((740, 0), (960, 1130))


def meet(a, b):
    (x1, y1), (x2, y2) = a
    (x3, y3), (x4, y4) = b
    d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
    t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d
    return (x1 + t * (x2 - x1), y1 + t * (y2 - y1))


def main():
    im = Image.open(SRC).convert('RGBA')
    a0 = np.asarray(im)[..., 3].astype(np.float32) / 255
    n, lab, st, _ = cv2.connectedComponentsWithStats((a0 > 0.08).astype(np.uint8))
    keep = np.zeros_like(a0)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > 4000:
            keep[lab == i] = 1
    keep = cv2.dilate(keep, np.ones((5, 5), np.uint8))
    ys, xs = np.where(a0 * keep > 0.08)
    pad = 24
    x0, x1 = max(0, xs.min() - pad), min(im.width, xs.max() + pad)
    y0, y1 = max(0, ys.min()), min(im.height, ys.max() + pad)
    crop = np.asarray(im).astype(np.float32)[y0:y1, x0:x1] / 255
    rgb = crop[..., :3].copy()
    A = (crop[..., 3] * keep[y0:y1, x0:x1]).astype(np.float32)
    H, W = A.shape
    sh = (H, W)
    uv = lambda p: ((p[0] - x0) / W, (p[1] - y0) / H)

    pivot = meet(ROPE_L, ROPE_R)
    yy, xx = np.mgrid[0:H, 0:W]
    m = A.sum()
    com = ((xx * A).sum() / m + x0, (yy * A).sum() / m + y0)

    hard = {k: BL.poly_mask(sh, [uv(p) for p in v], 0) for k, v in PARTS.items()}
    soft = {k: cv2.GaussianBlur(v, (0, 0), 1.2) for k, v in hard.items()}
    layers = {k: (rgb, A * soft[k]) for k in PARTS}
    removed = cv2.GaussianBlur(np.maximum.reduce(list(hard.values())), (0, 0), 1.2)
    core = A * (1 - removed)
    # bits of paint the polygons missed (feather tips, boot edges, fingertips) end up as islands cut off from the
    # body: hand each to the nearest moving part instead of leaving it floating on 'main'
    n, lab, st, _ = cv2.connectedComponentsWithStats((core > 0.05).astype(np.uint8))
    big = st[1:, cv2.CC_STAT_AREA].max()
    dist = {k: cv2.distanceTransform((1 - v > 0.5).astype(np.uint8), cv2.DIST_L2, 5) for k, v in hard.items()}
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > 0.05 * big:
            continue
        isl = lab == i
        k = min(dist, key=lambda k: dist[k][isl].min())
        if dist[k][isl].min() > 60:
            continue
        isl = cv2.dilate(isl.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
        layers[k] = (rgb, np.maximum(layers[k][1], A * isl))
        core = core * (1 - isl)
    band = BL.grow((core > 0.5).astype(np.float32), 34) * np.maximum.reduce(list(hard.values())) * A
    main_rgb = BL.inpaint(rgb, (core > 0.5).astype(np.float32), band)
    main_rgb = main_rgb * (1 - 0.3 * cv2.GaussianBlur(band, (0, 0), 10)[..., None])
    main_a = np.maximum(core, band)
    # the left rope runs behind the head: the inpaint smears it, and the clean cut-out look shows the smear where the
    # head tilts. Redraw it there from its own run further up (a copy slid along the rope, so it lines up)
    (rx0, ry0), (rx1, ry1) = ROPE_L
    ux, uy = rx1 - rx0, ry1 - ry0
    ln = math.hypot(ux, uy)
    ux, uy = ux / ln, uy / ln
    sx, sy = xx + x0, yy + y0  # source pixels
    across = np.abs((sx - rx0) * uy - (sy - ry0) * ux)
    near_head = BL.grow(hard['head'], 24) > 0.5
    strip = (across < 11) & near_head & (core < 0.5)  # only where the paint was filled in, never over the epaulette
    slide = 380
    mx = np.clip(np.round(xx - ux * slide).astype(np.int32), 0, W - 1)
    my = np.clip(np.round(yy - uy * slide).astype(np.int32), 0, H - 1)
    ra = np.where(strip, A[my, mx], 0).astype(np.float32)
    ra = cv2.GaussianBlur(ra, (0, 0), 0.6)
    main_rgb = np.where(strip[..., None], rgb[my, mx], main_rgb)
    main_a = np.where(strip, np.maximum(ra, main_a * (1 - (across < 11))), main_a)
    layers['main'] = (main_rgb, main_a)

    out_dir = os.path.join(ROOT, 'public', 'assets', 'cast', 'layers', ID)
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, f))
    sil = cv2.GaussianBlur(A, (0, 0), 5)
    sil = cv2.resize(sil, (round(W * 512 / H), 512), interpolation=cv2.INTER_AREA)
    Image.fromarray(np.uint8(np.clip(sil, 0, 1) * 255), 'L').convert('RGB').save(os.path.join(out_dir, 'silhouette.webp'), 'WEBP', quality=90)

    r = lambda p: [round(v, 4) for v in uv(p)]
    meta = {
        'kind': 'trapeze',
        'aspect': round(W / H, 4),
        'layers': [],
        'pivots': {**{k: r(v) for k, v in PIVOTS.items()}, 'pivot': r(pivot), 'com': r(com), 'ropeL': r(ROPE_L[0]), 'ropeR': r(ROPE_R[0])},
        # how far the painting leans off a true hang about the pivot (radians, + counter-clockwise on screen)
        'hangTilt': round(math.atan2(com[0] - pivot[0], com[1] - pivot[1]), 4),
        # the figure from the top of the feather to the toe of the hanging boot, in the crop's heights
        'figureTop': round((320 - y0) / H, 4),
    }
    for name in ORDER:
        c, a = layers[name]
        a = np.clip(a, 0, 1)
        yy2, xx2 = np.where(a > 2 / 255)
        p = 8
        lx0, lx1 = max(0, xx2.min() - p), min(W, xx2.max() + p + 1)
        ly0, ly1 = max(0, yy2.min() - p), min(H, yy2.max() + p + 1)
        lx1 = min(W, lx0 + (lx1 - lx0 + 3) // 4 * 4)
        ly1 = min(H, ly0 + (ly1 - ly0 + 3) // 4 * 4)
        cc = BL.bleed(c[ly0:ly1, lx0:lx1], a[ly0:ly1, lx0:lx1])
        ca = a[ly0:ly1, lx0:lx1]
        for S in SIZES:
            s = S / H
            w, h = max(4, round((lx1 - lx0) * s)), max(4, round((ly1 - ly0) * s))
            interp = cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC
            cs = np.clip(cv2.resize(cc, (w, h), interpolation=interp), 0, 1)
            as_ = np.clip(cv2.resize(ca, (w, h), interpolation=interp), 0, 1)
            pm = cs * as_[..., None]
            img = np.concatenate([np.uint8(np.round(pm * 255)), np.uint8(np.round(as_ * 255))[..., None]], axis=2)
            Image.fromarray(img, 'RGBA').save(os.path.join(out_dir, f'{name}-{S}.webp'), 'WEBP', quality=92, alpha_quality=100, method=6)
        meta['layers'].append({'name': name, 'rect': [round(lx0 / W, 5), round(ly0 / H, 5), round(lx1 / W, 5), round(ly1 / H, 5)], 'z': Z[name]})

    # the sheet: every layer, the stack, and two test poses
    s = 640 / H
    w = int(W * s)
    gy, gx = np.mgrid[0:640, 0:w]
    chk = np.dstack([0.25 + 0.1 * ((gy // 16 + gx // 16) % 2)] * 3).astype(np.float32)
    small = {k: (cv2.resize(c, (w, 640), interpolation=cv2.INTER_AREA), cv2.resize(a, (w, 640), interpolation=cv2.INTER_AREA)) for k, (c, a) in layers.items()}
    tiles = []
    for k in ORDER:
        c, a = small[k]
        tiles.append(chk * (1 - a[..., None]) + c * a[..., None])
    piv = {'head': 'neck', 'arm': 'shoulder', 'kickLeg': 'kickKnee', 'dangleLeg': 'dangleKnee'}
    for pose in ({}, {'head': 7, 'arm': -14, 'kickLeg': 9, 'dangleLeg': -8}, {'head': -7, 'arm': 16, 'kickLeg': -9, 'dangleLeg': 10}):
        out = chk.copy()
        for k in ORDER:
            c, a = small[k]
            ang = pose.get(k, 0)
            if k in piv:
                px, py = uv(PIVOTS[piv[k]])
                M = cv2.getRotationMatrix2D((px * w, py * 640), ang, 1)
            else:
                M = cv2.getRotationMatrix2D((0, 0), 0, 1)
            cw, aw = cv2.warpAffine(c, M, (w, 640)), cv2.warpAffine(a, M, (w, 640))
            out = out * (1 - aw[..., None]) + cw * aw[..., None]
        tiles.append(out)
    os.makedirs(os.path.join(ROOT, 'shots', 'v4-cast'), exist_ok=True)
    cv2.imwrite(os.path.join(ROOT, 'shots', 'v4-cast', 'layers-trapeze.jpg'), np.uint8(np.clip(np.concatenate(tiles, axis=1)[..., ::-1] * 255, 0, 255)), [cv2.IMWRITE_JPEG_QUALITY, 88])

    path = os.path.join(ROOT, 'src', 'three', 'show', 'castLayers.json')
    allm = json.load(open(path, encoding='utf-8'))
    allm[ID] = meta
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(allm, f, indent=1)
    print(ID, meta['aspect'], meta['pivots'], 'tilt', meta['hangTilt'], 'top', meta['figureTop'], 'size', W, H, 'pivot px', pivot)


if __name__ == '__main__':
    main()
