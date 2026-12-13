"""
The cast as magic-lantern apparitions: each performer is the client's own artwork, projected, rather than
a body inflated from it. This prepares the art.

For each cut-out in design-refs/cast/cut/ it crops to the figure (with room around it for the glow),
writes public/assets/cast/<id>-ghost.webp at 2048 px tall with its alpha, and records where the figure's
hips, feet, top and throwing hand are in that image, in src/three/show/ghosts.json.

  python scripts/build-ghosts.py        (needs Pillow and numpy)
"""
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
IDS = ['ringmaster', 'clown', 'jester', 'magician']
OUT_H = 2048
PAD_X = 0.1  # of the figure's height, either side, for the glow and the smoke
PAD_TOP = 0.04

# the joint table and sheet layout from scripts/build-cast.py: points marked on the shared art sheet
src = open(os.path.join(ROOT, 'scripts', 'build-cast.py'), encoding='utf-8').read()
ns = {}
exec('\n'.join(l for l in src.split('\n') if l.startswith(('WORLD_H', 'PANELS', 'SHEET'))), ns)
start = src.index('JOINTS = {')
end = src.index('\n}\n', start) + 2
exec(src[start:end], ns)
WORLD_H, PANELS, SHEET, JOINTS = ns['WORLD_H'], ns['PANELS'], ns['SHEET'], ns['JOINTS']


def to_src(id, p):
    off, k = PANELS[id]
    return np.array([(p[0] / SHEET - off) / k, p[1] / SHEET / k], float)



def edt(inside):
    """Exact Euclidean distance from every inside pixel to the nearest outside one (Felzenszwalb), numpy only."""
    INF = 1e12

    def pass1(f):
        n = len(f)
        d = np.zeros(n)
        v = np.zeros(n, int)
        z = np.zeros(n + 1)
        k = 0
        v[0] = 0
        z[0], z[1] = -INF, INF
        for q in range(1, n):
            s_ = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
            while s_ <= z[k]:
                k -= 1
                s_ = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
            k += 1
            v[k] = q
            z[k], z[k + 1] = s_, INF
        k = 0
        for q in range(n):
            while z[k + 1] < q:
                k += 1
            d[q] = (q - v[k]) ** 2 + f[v[k]]
        return d

    f = np.where(inside, INF, 0.0)
    for x in range(f.shape[1]):
        f[:, x] = pass1(f[:, x])
    for y in range(f.shape[0]):
        f[y, :] = pass1(f[y, :])
    return np.sqrt(f)


def maxpool(a, r):
    """Local maximum over a (2r+1) square, by shifted maxima (separable)."""
    out = a.copy()
    for axis in (0, 1):
        acc = out.copy()
        for k in range(1, r + 1):
            acc = np.maximum(acc, np.roll(out, k, axis))
            acc = np.maximum(acc, np.roll(out, -k, axis))
        out = acc
    return out


def boxblur(a, r):
    out = a.copy()
    for axis in (0, 1):
        acc = out.copy()
        for k in range(1, r + 1):
            acc += np.roll(out, k, axis) + np.roll(out, -k, axis)
        out = acc / (2 * r + 1)
    return out


def depth_map(alpha, head_uv, chest_uv):
    """
    A front relief for a flat figure: every part gets a rounded cross-section sized to its own local width
    (an arm a thin tube, the torso a deep barrel), the head a fuller dome. Returns depth in pixels of the
    working size, and the working mask.
    """
    H = 360
    W = round(alpha.shape[1] * H / alpha.shape[0])
    m = np.asarray(Image.fromarray(alpha).resize((W, H), Image.BILINEAR)) > 110
    dt = edt(m)
    # the local radius: the widest the part gets nearby
    R = boxblur(maxpool(dt, 7), 4)
    # no part is deeper than a body is: wide cloth (a coat's skirt, a cloak) goes flat at the front like a garment
    R = np.minimum(np.maximum(R, 1.0), 0.06 * H)
    dc = np.minimum(dt, R)
    h = np.sqrt(np.clip(2 * R * dc - dc * dc, 0, None))
    # a broad body volume on top: the torso and the middle of a coat swell, thin limbs barely change
    h += 0.55 * boxblur(dt, 12)
    yy, xx = np.mgrid[0:H, 0:W]
    # the chest: a wide soft swell
    cx, cy = chest_uv[0] * W, (1 - chest_uv[1]) * H
    rr = 0.13 * H
    h += np.where(m, 0.3 * rr * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (0.5 * rr * rr)), 0)
    # the head: the nearest thing to you
    cx, cy = head_uv[0] * W, (1 - head_uv[1]) * H
    rr = min(dt[int(min(H - 1, max(0, cy))), int(min(W - 1, max(0, cx)))], 0.07 * H) * 1.35 + 1
    dome = np.sqrt(np.clip(rr * rr - ((xx - cx) ** 2 + (yy - cy) ** 2), 0, None))
    h = np.maximum(h, np.where(m, dome + 0.55 * boxblur(dt, 12) * (dome > 0), 0))
    h = boxblur(h * m, 1)
    return h, H

meta = {}
for id in IDS:
    im = Image.open(os.path.join(ROOT, 'design-refs', 'cast', 'cut', f'{id}.png')).convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 20)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    fig_h = y1 - y0
    cx0 = int(x0 - PAD_X * fig_h)
    cx1 = int(x1 + PAD_X * fig_h)
    cy0 = int(y0 - PAD_TOP * fig_h)
    cy1 = int(y1 + 2)
    # pad onto a transparent canvas so the crop may run past the image's edges
    canvas = Image.new('RGBA', (cx1 - cx0, cy1 - cy0), (0, 0, 0, 0))
    canvas.paste(im, (-cx0, -cy0))
    scale = OUT_H / canvas.height
    out = canvas.resize((round(canvas.width * scale), OUT_H), Image.LANCZOS)
    # bleed the colour out under transparent pixels, so filtering never pulls in black fringes
    rgb = np.asarray(out)[..., :3].astype(np.float32)
    al = np.asarray(out)[..., 3:].astype(np.float32) / 255
    blur = Image.fromarray(np.uint8(rgb * al)).resize((out.width // 16, out.height // 16), Image.BILINEAR).resize(out.size, Image.BILINEAR)
    wsum = Image.fromarray(np.uint8(al[..., 0] * 255)).resize((out.width // 16, out.height // 16), Image.BILINEAR).resize(out.size, Image.BILINEAR)
    fill = np.asarray(blur).astype(np.float32) / np.maximum(np.asarray(wsum)[..., None].astype(np.float32) / 255, 1e-3)
    rgb = rgb * al + np.clip(fill, 0, 255) * (1 - al)
    alpha = np.asarray(out)[..., 3].copy()
    if id == 'ringmaster':
        # the drawing's paper shows through between coat, arm and cane: clear the big enclosed white
        # pockets (the shirt and collar are small and sit at the throat, so they stay)
        from collections import deque
        q = 4  # label at quarter resolution: plain Python flood fill, no scipy needed
        small = out.resize((out.width // q, out.height // q), Image.BILINEAR)
        s_rgb = np.asarray(small)[..., :3]
        s_a = np.asarray(small)[..., 3]
        white = (s_rgb.min(axis=2) >= 222) & (s_a > 128)
        h, w = white.shape
        seen = np.zeros_like(white)
        holes = np.zeros_like(white)
        for y in range(h):
            for x in range(w):
                if not white[y, x] or seen[y, x]:
                    continue
                comp = []
                dq = deque([(y, x)])
                seen[y, x] = True
                while dq:
                    cy, cx = dq.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < h and 0 <= nx < w and white[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            dq.append((ny, nx))
                ys_, xs_ = zip(*comp)
                my, mx = sum(ys_) / len(comp) / h, sum(xs_) / len(comp) / w
                throat = abs(mx - 0.52) < 0.09 and 0.12 < my < 0.32
                if len(comp) > 60 and not throat:
                    for p in comp:
                        holes[p] = True
        # grow a little to eat the anti-aliased rim, then back to full size
        grown = holes.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            grown |= np.roll(holes, (dy, dx), axis=(0, 1))
        full = np.asarray(Image.fromarray(np.uint8(grown) * 255).resize(out.size, Image.NEAREST)) > 0
        alpha[full] = 0
    final = Image.fromarray(np.concatenate([np.uint8(rgb), alpha[..., None]], axis=2), 'RGBA')
    final.save(os.path.join(ROOT, 'public', 'assets', 'cast', f'{id}-ghost.webp'), 'WEBP', quality=90, alpha_quality=95, method=6)

    def uv(p):
        """normalised position in the output image, u from the left and v from the bottom"""
        x, y = p
        return [round((x - cx0) / (cx1 - cx0), 4), round(1 - (y - cy0) / (cy1 - cy0), 4)]

    j = {k: to_src(id, v) for k, v in JOINTS[id].items()}
    meta[id] = {
        'aspect': round(final.width / final.height, 4),
        # the plane is as tall as the crop; the figure (top to feet) is WORLD_H of it
        'height': round(WORLD_H * (cy1 - cy0) / fig_h, 4),
        'hips': uv(j['hips']),
        'tipL': uv(j['tipL']),
        'tipR': uv(j['tipR']),
        'head': uv(j['head']),
        # pivots for the living painting (src/three/show/PaintedBanner.tsx)
        **{k: uv(j[k]) for k in ('neck', 'chest', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'knL', 'knR', 'top')},
    }
    # the relief: depth from the front, saved alongside the art (grey, 0 = the canvas, 1 = the nearest point)
    h, hh = depth_map(np.asarray(final)[..., 3], meta[id]['head'], meta[id]['chest'])
    peak = float(h.max())
    img = Image.fromarray(np.uint8(np.clip(h / max(peak, 1e-6), 0, 1) * 255)).resize((round(final.width * 1024 / final.height), 1024), Image.BICUBIC)
    img.save(os.path.join(ROOT, 'public', 'assets', 'cast', f'{id}-depth.webp'), 'WEBP', quality=92, method=6)
    # the nearest point, in metres in front of the canvas (pixels of the working size -> metres of the plane)
    meta[id]['depth'] = round(peak * meta[id]['height'] / hh, 4)
    print(id, final.size, meta[id])

with open(os.path.join(ROOT, 'src', 'three', 'show', 'ghosts.json'), 'w') as f:
    json.dump(meta, f, indent=1)
