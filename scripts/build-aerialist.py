"""
Cuts the third act's painting (the aerialist jester hanging in a hoop, design-refs/cast/aerialist/aerialist-src.png)
into layers for its projection (src/three/show/Aerialist.tsx), the way scripts/build-layers.py does for the others.

He grips the hoop with one hand and hooks a leg over it, so hoop, body and limbs are one piece ('main'); the head
(hat, hair, face) is its own layer on the neck, and the waist of the body under it is inpainted so it can tilt.
The long arm that loops below him hangs free: the component waves everything below SWAY_Y like a ribbon.

Also measured here: the hoop's top (where the rope ties on) and the figure's centre of mass (the rig hangs so that
it sits under the rope, as a real hanging weight does).

Outputs
  public/assets/cast/layers/aerialist/<layer>-{2048,1024}.webp and silhouette.webp
  src/three/show/castLayers.json  ->  "aerialist"
  shots/v4-cast/layers-aerialist.jpg

  python scripts/build-aerialist.py      (needs numpy, Pillow and opencv)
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

ID = 'aerialist'
SRC = os.path.join(ROOT, 'design-refs', 'cast', 'aerialist', 'aerialist-src.png')
SIZES = [2048, 1024]
ORDER = ['main', 'head']
Z = {'main': 0.2, 'head': 0.34}

# in the source painting's pixels (1414 x 2000)
HEAD = [(655, 1130), (670, 1080), (700, 1035), (760, 1014), (820, 1018), (846, 1040), (880, 1090), (910, 1128), (960, 1132),
        (1012, 1108), (1028, 1062), (1060, 1042), (1098, 1068), (1088, 1106), (1052, 1130), (1010, 1152), (962, 1176),
        (902, 1196), (882, 1216), (892, 1262), (872, 1296), (836, 1312), (800, 1332), (770, 1338), (740, 1322), (716, 1342),
        (698, 1342), (678, 1302), (664, 1242), (654, 1182)]
NECK = (822, 1300)
# below this the long arm hangs free and waves
SWAY_Y = 1530


def main():
    im = Image.open(SRC).convert('RGBA')
    a0 = np.asarray(im)[..., 3].astype(np.float32) / 255
    # drop the stray speck in the painting (and any like it): only the big connected shapes are the figure
    n, lab, st, _ = cv2.connectedComponentsWithStats((a0 > 0.08).astype(np.uint8))
    keep = np.zeros_like(a0)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > 4000:
            keep[lab == i] = 1
    keep = cv2.dilate(keep, np.ones((5, 5), np.uint8))
    ys, xs = np.where(a0 * keep > 0.08)
    pad = 24
    x0, x1 = max(0, xs.min() - pad), min(im.width, xs.max() + pad)
    y0, y1 = max(0, ys.min() - pad), min(im.height, ys.max() + pad)
    crop = np.asarray(im).astype(np.float32)[y0:y1, x0:x1] / 255
    rgb = crop[..., :3].copy()
    A = (crop[..., 3] * keep[y0:y1, x0:x1]).astype(np.float32)
    H, W = A.shape
    sh = (H, W)
    uv = lambda p: ((p[0] - x0) / W, (p[1] - y0) / H)

    # the rope ties on at the very top of the hoop; the centre of mass is where the paint is
    top = np.where(A > 0.5)
    ty = top[0].min()
    tx = top[1][top[0] < ty + 6].mean()
    attach = (tx / W, ty / H)
    yy, xx = np.mgrid[0:H, 0:W]
    m = A.sum()
    com = ((xx * A).sum() / m / W, (yy * A).sum() / m / H)

    head_hard = BL.poly_mask(sh, [uv(p) for p in HEAD], 0)
    head_a = A * cv2.GaussianBlur(head_hard, (0, 0), 1.2)
    core = A * (1 - cv2.GaussianBlur(head_hard, (0, 0), 1.2))
    band = BL.grow((core > 0.5).astype(np.float32), 40) * head_hard * A
    main_rgb = BL.inpaint(rgb, (core > 0.5).astype(np.float32), band)
    main_rgb = main_rgb * (1 - 0.3 * cv2.GaussianBlur(band, (0, 0), 10)[..., None])
    layers = {'main': (main_rgb, np.maximum(core, band)), 'head': (rgb, head_a)}

    out_dir = os.path.join(ROOT, 'public', 'assets', 'cast', 'layers', ID)
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, f))
    sil = cv2.GaussianBlur(A, (0, 0), 5)
    sil = cv2.resize(sil, (round(W * 512 / H), 512), interpolation=cv2.INTER_AREA)
    Image.fromarray(np.uint8(np.clip(sil, 0, 1) * 255), 'L').convert('RGB').save(os.path.join(out_dir, 'silhouette.webp'), 'WEBP', quality=90)

    meta = {
        'kind': 'aerialist',
        'aspect': round(W / H, 4),
        'layers': [],
        'pivots': {'attach': [round(attach[0], 4), round(attach[1], 4)], 'com': [round(com[0], 4), round(com[1], 4)], 'neck': [round(v, 4) for v in uv(NECK)]},
        'swayY': round((SWAY_Y - y0) / H, 4),
        # how far the painting leans off a true hang (radians, + is counter-clockwise on screen)
        'hangTilt': round(math.atan2(com[0] - attach[0], (com[1] - attach[1]) / (W / H)) * 1.0, 4),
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

    # the sheet: both layers, the stack, and the head tilted both ways
    s = 640 / H
    w = int(W * s)
    gy, gx = np.mgrid[0:640, 0:w]
    chk = np.dstack([0.25 + 0.1 * ((gy // 16 + gx // 16) % 2)] * 3).astype(np.float32)
    tiles = []
    small = {k: (cv2.resize(c, (w, 640), interpolation=cv2.INTER_AREA), cv2.resize(a, (w, 640), interpolation=cv2.INTER_AREA)) for k, (c, a) in layers.items()}
    for k in ORDER:
        c, a = small[k]
        tiles.append(chk * (1 - a[..., None]) + c * a[..., None])
    nx, ny = uv(NECK)
    for ang in (0, 9, -9):
        out = chk.copy()
        for k in ORDER:
            c, a = small[k]
            M = cv2.getRotationMatrix2D((nx * w, ny * 640), ang if k == 'head' else 0, 1)
            cw, aw = cv2.warpAffine(c, M, (w, 640)), cv2.warpAffine(a, M, (w, 640))
            out = out * (1 - aw[..., None]) + cw * aw[..., None]
        tiles.append(out)
    os.makedirs(os.path.join(ROOT, 'shots', 'v4-cast'), exist_ok=True)
    cv2.imwrite(os.path.join(ROOT, 'shots', 'v4-cast', 'layers-aerialist.jpg'), np.uint8(np.clip(np.concatenate(tiles, axis=1)[..., ::-1] * 255, 0, 255)), [cv2.IMWRITE_JPEG_QUALITY, 88])

    path = os.path.join(ROOT, 'src', 'three', 'show', 'castLayers.json')
    allm = json.load(open(path, encoding='utf-8'))
    allm[ID] = meta
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(allm, f, indent=1)
    print(ID, meta['aspect'], meta['pivots'], 'tilt', meta['hangTilt'], 'size', W, H)


if __name__ == '__main__':
    main()
