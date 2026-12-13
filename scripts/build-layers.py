"""
Cuts each performer's painting into depth layers for the living sideshow banner (src/three/show/PaintedBanner.tsx).

The paintings are the client's art: nothing here repaints or re-tints them. Each layer is the painting's own pixels
under a hand-drawn mask; the only new pixels are the ones nobody could see before (the torso behind an arm, the
ruff behind a chin), filled by inpainting from the surrounding paint and shaded a touch darker, as occluded paint is.

Inputs
  design-refs/cast/cut/<id>.png            the client's cut-outs (colour)
  public/assets/cast/<id>-ghost.webp       the cropped, cleaned figure (alpha, and the crop every uv refers to)
  asset-src/cast-layers/<id>/rig.json      the masks (polygons in ghost uv, x right, y down), pivots and depths

Outputs
  public/assets/cast/layers/<id>/<layer>-{2048,1024}.webp   premultiplied RGB + alpha, cropped to the layer
  src/three/show/castLayers.json                            per performer: aspect, layer rects and depths, pivots
  shots/v4-cast/layers-<id>.jpg                             a debug sheet: every layer, the stack, a test pose

  python scripts/build-layers.py [id ...]      (needs numpy, Pillow and opencv)
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
IDS = ['ringmaster', 'clown', 'jester', 'magician']
PAD_X, PAD_TOP = 0.1, 0.04  # build-ghosts.py's crop, so the colour lines up with the ghost's alpha
SIZES = [2048, 1024]
ORDER = ['far', 'body', 'farArm', 'head', 'upper', 'fore', 'hand']
ARM = ['upper', 'fore', 'hand']


def load(id):
    ghost = Image.open(os.path.join(ROOT, 'public', 'assets', 'cast', f'{id}-ghost.webp')).convert('RGBA')
    im = Image.open(os.path.join(ROOT, 'design-refs', 'cast', 'cut', f'{id}.png')).convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 20)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    fh = y1 - y0
    cx0, cx1 = int(x0 - PAD_X * fh), int(x1 + PAD_X * fh)
    cy0, cy1 = int(y0 - PAD_TOP * fh), int(y1 + 2)
    canvas = Image.new('RGBA', (cx1 - cx0, cy1 - cy0), (0, 0, 0, 0))
    canvas.paste(im, (-cx0, -cy0))
    col = canvas.resize(ghost.size, Image.LANCZOS)
    rgb = np.asarray(col)[..., :3].astype(np.float32) / 255
    ga = np.asarray(ghost).astype(np.float32) / 255
    # the cut-out's own colour where it has any, else the ghost's bled colour (never pure black at an edge)
    ca = np.asarray(col)[..., 3:].astype(np.float32) / 255
    rgb = rgb * (ca > 0.02) + ga[..., :3] * (ca <= 0.02)
    return rgb, ga[..., 3]


def poly_mask(shape, pts, feather=1.2):
    """an anti-aliased polygon in ghost uv (x right, y down), feathered by `feather` px"""
    H, W = shape
    m = np.zeros((H * 4 // 4, W), np.uint8)
    p = np.array([[x * W * 16, y * H * 16] for x, y in pts], np.int32)
    cv2.fillPoly(m, [p], 255, lineType=cv2.LINE_AA, shift=4)
    m = m.astype(np.float32) / 255
    if feather > 0:
        m = cv2.GaussianBlur(m, (0, 0), feather)
    return m


def polys_mask(shape, layer, feather=1.2):
    """a layer's mask: one polygon ('poly') or the union of several ('polys')"""
    ps = layer.get('polys') or [layer['poly']]
    return np.maximum.reduce([poly_mask(shape, p, feather) for p in ps])


def disc(shape, c, r):
    H, W = shape
    m = np.zeros(shape, np.uint8)
    cv2.circle(m, (int(c[0] * W * 16), int(c[1] * H * 16)), int(r * H * 16), 255, -1, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 1.2)


def grow(m, px):
    if px <= 0:
        return m
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))
    return cv2.dilate(m, k)


def shrink(m, px):
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))
    return cv2.erode(m, k)


def inpaint(rgb, known, hole, scale=0.5):
    """fill `hole` from the `known` paint around it: Navier-Stokes at half size (smooth, no streaks), back up to
    full size, then the paint's own grain added back so the patch is not a smear"""
    H, W = known.shape
    ys, xs = np.where(hole > 0.02)
    if len(xs) == 0:
        return rgb
    m = 80
    x0, x1 = max(0, xs.min() - m), min(W, xs.max() + m)
    y0, y1 = max(0, ys.min() - m), min(H, ys.max() + m)
    crop = rgb[y0:y1, x0:x1]
    unknown = ((known[y0:y1, x0:x1] < 0.5) | (hole[y0:y1, x0:x1] > 0.02)).astype(np.uint8)
    sw, sh = max(1, int((x1 - x0) * scale)), max(1, int((y1 - y0) * scale))
    small = cv2.resize(np.uint8(np.clip(crop * 255, 0, 255)), (sw, sh), interpolation=cv2.INTER_AREA)
    um = cv2.resize(unknown * 255, (sw, sh), interpolation=cv2.INTER_NEAREST)
    um = grow(um, 1)
    filled = cv2.inpaint(small, um, 9, cv2.INPAINT_NS)
    # a second, blurrier pass smooths the NS streaks inside big holes
    filled = cv2.inpaint(cv2.GaussianBlur(filled, (0, 0), 2.0), um, 5, cv2.INPAINT_TELEA) * 0.5 + filled * 0.5
    big = cv2.resize(filled.astype(np.uint8), (x1 - x0, y1 - y0), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    big = cv2.GaussianBlur(big, (0, 0), 3)
    # grain: the high frequencies of the known paint nearby, tiled in by a random offset
    rng = np.random.default_rng(7)
    hf = crop - cv2.GaussianBlur(crop, (0, 0), 3)
    hf = np.roll(hf, (int(rng.integers(20, 60)), int(rng.integers(20, 60))), axis=(0, 1))
    hf *= known[y0:y1, x0:x1, None] > 0.5
    big = big + hf * 0.6
    out = rgb.copy()
    h = hole[y0:y1, x0:x1, None]
    out[y0:y1, x0:x1] = crop * (1 - h) + big * h
    return out


def bleed(rgb, a):
    """colour under transparent pixels taken from the nearest paint (only matters for the 1024 mip chain)"""
    w = cv2.GaussianBlur(a, (0, 0), 6)[..., None]
    c = cv2.GaussianBlur(rgb * a[..., None], (0, 0), 6)
    f = c / np.maximum(w, 1e-4)
    return rgb * a[..., None] + f * (1 - a[..., None])


def build(id):
    rig = json.load(open(os.path.join(ROOT, 'asset-src', 'cast-layers', id, 'rig.json'), encoding='utf-8'))
    rgb, A = load(id)
    # drop faint specks left in the cut-out's alpha (they light up as lines once the rim catches them)
    A = np.where(cv2.GaussianBlur(A, (0, 0), 2) < 0.06, 0, A).astype(np.float32)
    H, W = A.shape
    sh = (H, W)
    L = rig['layers']
    piv = rig['pivots']
    P = {k: polys_mask(sh, v) for k, v in L.items()}
    arm_u = np.maximum.reduce([P[k] for k in ARM])
    arm_u = grow(arm_u, 3)
    # the arm's segments each carry a round end at their pivots, so a turning joint never opens a notch
    jr = rig.get('jointR', 0.022)
    # the parent's cap is the larger one, so the child's feathered cap always lands on solid paint (no seam ring)
    caps = {'upper': [('shoulder', 1.0), ('elbow', 1.45)], 'fore': [('elbow', 1.0), ('wrist', 1.45)], 'hand': [('wrist', 1.0)]}
    alpha = {}
    for k in ARM:
        m = P[k]
        for j, r in caps[k]:
            m = np.maximum(m, disc(sh, piv[j], jr * r) * arm_u)
        alpha[k] = A * m
    # the parts above the body: exactly their masks
    for k in ('head', 'farArm'):
        if k in P:
            alpha[k] = A * P[k]
    # the far layer reaches a little under the body, so parallax never opens a seam between them
    if 'far' in P:
        ov = rig.get('farOverlap', 40)
        alpha['far'] = A * np.clip(cv2.GaussianBlur(grow((P['far'] > 0.5).astype(np.float32), ov), (0, 0), 2), 0, 1)
    # the body: everything that is left, plus what was hidden behind the moving parts
    # unions are taken on the hard masks and feathered after, so a cut shared by two parts leaves no half-alpha line
    hard = {k: polys_mask(sh, v, 0) for k, v in L.items()}
    moving = cv2.GaussianBlur(np.maximum.reduce([hard[k] for k in L if k != 'far']), (0, 0), 1.2)
    removed = cv2.GaussianBlur(np.maximum.reduce(list(hard.values())), (0, 0), 1.2)
    core = A * (1 - removed)
    fill = np.zeros(sh, np.float32)
    for f in rig.get('fill', []):
        fill = np.maximum(fill, poly_mask(sh, f, 3))
    # a seam band: wherever a moving part meets the body, the body carries on under it for a few px
    band = grow((core > 0.5).astype(np.float32), rig.get('band', 18)) * moving
    hidden = np.clip(np.maximum(fill, band), 0, 1) * A * moving
    body_a = np.maximum(core, hidden)
    body_rgb = inpaint(rgb, (core > 0.5).astype(np.float32), hidden)
    # occluded paint sits in shadow: darker towards the middle of the hidden area
    depth = cv2.GaussianBlur(hidden, (0, 0), 14)
    body_rgb = body_rgb * (1 - 0.32 * depth[..., None])
    layers = {'body': (body_rgb, body_a)}
    for k, a in alpha.items():
        layers[k] = (rgb, a)
    if 'far' in alpha:
        # the far layer is whole behind the parts that move in front of it (a cane, a hand): inpainted there too
        cover = grow(np.maximum.reduce([hard[k] for k in L if k != 'far']), 3) * (alpha['far'] > 0.02)
        far_rgb = inpaint(rgb, ((alpha['far'] > 0.5) & (cover < 0.5)).astype(np.float32), cv2.GaussianBlur(cover, (0, 0), 1.2))
        layers['far'] = (far_rgb, alpha['far'])

    out_dir = os.path.join(ROOT, 'public', 'assets', 'cast', 'layers', id)
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, f))
    # the figure's silhouette, soft: the rim light only lives near the outer edge, never along an inner cut
    sil = cv2.GaussianBlur(A, (0, 0), 5)
    sil = cv2.resize(sil, (round(W * 512 / H), 512), interpolation=cv2.INTER_AREA)
    Image.fromarray(np.uint8(np.clip(sil, 0, 1) * 255), 'L').convert('RGB').save(os.path.join(out_dir, 'silhouette.webp'), 'WEBP', quality=90)
    meta = {'aspect': round(W / H, 4), 'layers': [], 'pivots': {k: [round(v[0], 4), round(v[1], 4)] for k, v in piv.items()}}
    for k in ('eyes', 'throwSide', 'fx', 'farSway'):
        if k in rig:
            meta[k] = rig[k]
    for name in ORDER:
        if name not in layers:
            continue
        c, a = layers[name]
        a = np.clip(a, 0, 1)
        ys, xs = np.where(a > 2 / 255)
        pad = 8
        x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad + 1)
        y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad + 1)
        # whole multiples of 4 px, so the half size lands on whole pixels too
        x1 = min(W, x0 + (x1 - x0 + 3) // 4 * 4)
        y1 = min(H, y0 + (y1 - y0 + 3) // 4 * 4)
        cc = bleed(c[y0:y1, x0:x1], a[y0:y1, x0:x1])
        ca = a[y0:y1, x0:x1]
        for S in SIZES:
            s = S / H
            w, h = max(4, round((x1 - x0) * s)), max(4, round((y1 - y0) * s))
            cs = cv2.resize(cc, (w, h), interpolation=cv2.INTER_AREA) if s < 1 else cc
            as_ = cv2.resize(ca, (w, h), interpolation=cv2.INTER_AREA) if s < 1 else ca
            # premultiplied: filtering and mips never pull colour out of the empty pixels
            pm = np.clip(cs, 0, 1) * as_[..., None]
            img = np.concatenate([np.uint8(np.round(pm * 255)), np.uint8(np.round(as_ * 255))[..., None]], axis=2)
            Image.fromarray(img, 'RGBA').save(os.path.join(out_dir, f'{name}-{S}.webp'), 'WEBP', quality=92, alpha_quality=100, method=6)
        meta['layers'].append({
            'name': name,
            # in ghost uv: left, top, right, bottom
            'rect': [round(x0 / W, 5), round(y0 / H, 5), round(x1 / W, 5), round(y1 / H, 5)],
            'z': L[name]['z'] if name in L else rig.get('bodyZ', 0.24),
            **({'sway': L[name]['sway']} if name in L and 'sway' in L[name] else {}),
            **({'sway': rig['bodySway']} if name == 'body' and 'bodySway' in rig else {}),
        })
    sheet(id, layers, rig, rgb, A)
    masks(id, rig, rgb, A)
    return meta


def masks(id, rig, rgb, A):
    """the masks drawn over the painting, for authoring the rig"""
    H, W = A.shape
    s = 1400 / H
    w = int(W * s)
    img = cv2.resize(rgb * A[..., None] + np.array([0.15, 0.3, 0.15]) * (1 - A[..., None]), (w, 1400))
    img = np.uint8(np.clip(img[..., ::-1] * 255, 0, 255)).copy()
    cols = {'far': (255, 128, 0), 'farArm': (255, 0, 255), 'head': (0, 255, 255), 'upper': (0, 255, 0), 'fore': (0, 160, 255), 'hand': (0, 0, 255)}
    for k, v in rig['layers'].items():
        for pp in v.get('polys') or [v['poly']]:
            p = np.array([[x * w, y * 1400] for x, y in pp], np.int32)
            cv2.polylines(img, [p], True, cols.get(k, (255, 255, 255)), 2)
    for f in rig.get('fill', []):
        p = np.array([[x * w, y * 1400] for x, y in f], np.int32)
        cv2.polylines(img, [p], True, (255, 255, 255), 1)
    for k, (x, y) in rig['pivots'].items():
        cv2.circle(img, (int(x * w), int(y * 1400)), 5, (255, 255, 0), -1)
    for i in range(1, 20):
        cv2.putText(img, f'{i / 20:.2f}', (2, int(i / 20 * 1400)), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (200, 200, 200), 1)
        cv2.putText(img, f'{i / 20:.2f}', (int(i / 20 * w), 12), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (200, 200, 200), 1)
    cv2.imwrite(os.path.join(ROOT, 'shots', 'v4-cast', f'masks-{id}.jpg'), img, [cv2.IMWRITE_JPEG_QUALITY, 88])


def sheet(id, layers, rig, rgb, A):
    """every layer on a checker, the restacked figure, and a test pose (arm coiled, head tilted) to catch tears"""
    H, W = A.shape
    s = 640 / H
    w = int(W * s)

    def chk():
        yy, xx = np.mgrid[0:640, 0:w]
        c = ((yy // 16 + xx // 16) % 2).astype(np.float32)
        return np.dstack([0.25 + 0.1 * c, 0.3 + 0.1 * c, 0.25 + 0.1 * c])

    def small(c, a):
        return cv2.resize(c, (w, 640), interpolation=cv2.INTER_AREA), cv2.resize(a, (w, 640), interpolation=cv2.INTER_AREA)

    tiles = []
    for name in ORDER:
        if name not in layers:
            continue
        c, a = small(*layers[name])
        t = np.uint8(np.clip(chk() * (1 - a[..., None]) + c * a[..., None], 0, 1) * 255)
        cv2.putText(t, name, (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2)
        tiles.append(t.astype(np.float32) / 255)

    def compose(pose):
        out = chk()
        piv = rig['pivots']
        for name in ORDER:
            if name not in layers:
                continue
            c, a = small(*layers[name])
            M = np.eye(3)
            # the arm chain: shoulder, then elbow, then wrist (angles in degrees, image space)
            chain = {'upper': ['shoulder'], 'fore': ['shoulder', 'elbow'], 'hand': ['shoulder', 'elbow', 'wrist']}.get(name, [])
            if name == 'head':
                chain = ['neck']
            for j in chain:
                ang = pose.get(j, 0)
                cx, cy = piv[j][0] * w, piv[j][1] * 640
                R = cv2.getRotationMatrix2D((cx, cy), ang, 1)
                M = M @ np.vstack([R, [0, 0, 1]])
            off = pose.get('shift', 0) * rig['layers'].get(name, {}).get('z', rig.get('bodyZ', 0.24)) * 60
            M = np.array([[1, 0, off], [0, 1, 0], [0, 0, 1]]) @ M
            cw = cv2.warpAffine(c, M[:2], (w, 640), flags=cv2.INTER_LINEAR)
            aw = cv2.warpAffine(a, M[:2], (w, 640), flags=cv2.INTER_LINEAR)
            out = out * (1 - aw[..., None]) + cw * aw[..., None]
        return out

    side = 1 if rig.get('throwSide', 'right') == 'right' else -1
    tiles.append(compose({}))
    tiles.append(compose({'shoulder': -14 * side, 'elbow': -40 * side, 'wrist': -35 * side, 'neck': 6, 'shift': 1}))
    tiles.append(compose({'shoulder': 22 * side, 'elbow': 25 * side, 'wrist': 30 * side, 'neck': -5, 'shift': -1}))
    while len(tiles) < 10:
        tiles.append(chk())
    row = np.concatenate([np.concatenate(tiles[:5], axis=1), np.concatenate(tiles[5:10], axis=1)], axis=0)
    os.makedirs(os.path.join(ROOT, 'shots', 'v4-cast'), exist_ok=True)
    cv2.imwrite(os.path.join(ROOT, 'shots', 'v4-cast', f'layers-{id}.jpg'), np.uint8(np.clip(row[..., ::-1] * 255, 0, 255)), [cv2.IMWRITE_JPEG_QUALITY, 88])


if __name__ == '__main__':
    ids = sys.argv[1:] or IDS
    path = os.path.join(ROOT, 'src', 'three', 'show', 'castLayers.json')
    allm = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    for id in ids:
        if not os.path.exists(os.path.join(ROOT, 'asset-src', 'cast-layers', id, 'rig.json')):
            print('no rig for', id)
            continue
        allm[id] = build(id)
        print(id, [l['name'] for l in allm[id]['layers']])
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(allm, f, indent=1)
