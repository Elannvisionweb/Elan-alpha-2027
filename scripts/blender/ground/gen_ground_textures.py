"""Victorian circus plaza ground: PBR texture maps, generated (no photos, no AI images).

    python scripts/blender/ground/gen_ground_textures.py asset-src/ground-plaza/textures

Writes, per set, <set>_basecolor.png (sRGB), _normal.png (OpenGL, +Y up), _roughness.png, _ao.png,
_height.png (16-bit; range in heights.json) and, for metal sets, _metallic.png:

  plaza     6 m tile, seamless: large irregular charcoal / slate / aged-grey slabs in uneven courses,
            worn and chipped edges, fine cracks, pitting, gritty joints
  path      4 m tile, seamless: the central walk, longer slabs laid across it, darker and cooler
  brass     1 m tile, seamless: aged brass for the inlay strips (scratches, patina, wear)
  medallion 12 m disc, not tiled: the plaza's centrepiece, radial stone courses with antique-brass rings,
            a sixteen-point compass star, a rosette and eight Victorian scrolls, all inlaid flush
  puddle_*, wet_*   alpha masks for the puddle and damp-patch decals

Lighting is never painted in: the base colour is albedo only, the AO map is a separate channel.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

OUT = sys.argv[1] if len(sys.argv) > 1 else 'textures'
os.makedirs(OUT, exist_ok=True)
HEIGHTS = {}


# ───────────────────────────── noise ─────────────────────────────

def tnoise(S, feat, rng, wrap=True):
    """smooth noise, zero mean, unit std, feature size `feat` px; periodic on the tile when wrap"""
    n = max(4, int(round(S / feat)))
    w = rng.standard_normal((n, n)).astype(np.float32)
    w = ndi.gaussian_filter(w, 0.9, mode='wrap' if wrap else 'reflect')
    z = ndi.zoom(w, S / n, order=3, mode='grid-wrap' if wrap else 'reflect', grid_mode=True)[:S, :S]
    return ((z - z.mean()) / (z.std() + 1e-6)).astype(np.float32)


def fbm(S, feat, rng, octaves=4, wrap=True):
    acc = np.zeros((S, S), np.float32)
    amp, tot = 1.0, 0.0
    for i in range(octaves):
        f = feat / (2 ** i)
        if f < 1.5:
            break
        acc += amp * tnoise(S, f, rng, wrap)
        tot += amp
        amp *= 0.5
    return acc / tot


def noise1d(S, feat, rng):
    """periodic 1-D smooth noise, unit std"""
    n = max(4, int(round(S / feat)))
    w = rng.standard_normal(n)
    w = ndi.gaussian_filter1d(w, 0.9, mode='wrap')
    z = ndi.zoom(w, S / n, order=3, mode='grid-wrap', grid_mode=True)[:S]
    return (z - z.mean()) / (z.std() + 1e-6)


def smooth(e):
    e = np.clip(e, 0, 1)
    return e * e * (3 - 2 * e)


# ───────────────────────────── layouts ─────────────────────────────

def course_layout(S, size_m, row_m, len_m, skew, wav_px, seed):
    """Uneven courses of slabs, seamless. Returns label map and distance-to-edge (px)."""
    rng = np.random.default_rng(seed)
    px = S / size_m
    hs = []
    while sum(hs) < size_m:
        hs.append(rng.uniform(*row_m))
    hs = np.array(hs) * size_m / sum(hs)
    R = len(hs)
    yb = np.concatenate([[0], np.cumsum(hs)]) * px
    X = np.arange(S, dtype=np.float32)[None, :]
    Y = np.arange(S, dtype=np.float32)[:, None]
    # wavy course lines, each its own; the last is the first again, one tile down
    off = np.stack([noise1d(S, rng.uniform(150, 400), rng) * wav_px for _ in range(R)])
    B = [yb[k] + off[k][None, :] for k in range(R)] + [yb[R] + off[0][None, :]]
    Bext = [B[R - 1] - S] + B
    e = np.zeros((S, S), np.int16)
    for b in Bext:
        e += (Y >= b)
    e -= 1
    row = (e - 1) % R
    top = np.zeros((S, S), np.float32)
    bot = np.zeros((S, S), np.float32)
    for i, b in enumerate(Bext):
        bb = np.broadcast_to(b, (S, S))
        m = e == i
        top[m] = bb[m]
        m2 = e == i - 1
        bot[m2] = bb[m2]
    dy = np.minimum(Y - top, bot - Y)
    label = np.zeros((S, S), np.int32)
    dx = np.full((S, S), 1e6, np.float32)
    for r in range(R):
        m = row == r
        ls = []
        while sum(ls) < size_m:
            ls.append(rng.uniform(*len_m))
        ls = np.array(ls) * size_m / sum(ls)
        C = len(ls)
        xb = (np.concatenate([[0], np.cumsum(ls)[:-1]]) * px + rng.uniform(0, S)) % S
        xb.sort()
        ymid = (yb[r] + yb[r + 1]) / 2
        Yr = np.broadcast_to(Y, (S, S))[m]
        Xr = np.broadcast_to(X, (S, S))[m]
        # each joint across the course leans a little and wanders: no two slabs are the same rectangle
        bx = [xb[j] + rng.uniform(-skew, skew) * (Yr - ymid) + noise1d(S, rng.uniform(60, 160), rng)[Yr.astype(int)] * wav_px * 0.6 for j in range(C)]
        bxe = [bx[C - 1] - S] + bx + [bx[0] + S]
        idx = np.zeros(Xr.shape, np.int16)
        for b in bxe:
            idx += (Xr >= b)
        idx -= 1
        left = np.choose(np.clip(idx, 0, C + 1), bxe)
        right = np.choose(np.clip(idx + 1, 0, C + 1), bxe)
        col = (idx - 1) % C
        label[m] = r * 1000 + col
        dx[m] = np.minimum(Xr - left, right - Xr)
    _, L = np.unique(label, return_inverse=True)
    return L.reshape(S, S).astype(np.int32), np.minimum(dx, dy).astype(np.float32)


# ───────────────────────────── stone ─────────────────────────────

def stone(S, L, d, pxm, palette, rough_range, rng, wrap=True, crack_frac=0.35, jw=(2.6, 4.6), bevel=(10, 22)):
    """height (m), albedo (sRGB 0..1), roughness, from a slab label map and edge distance (px)"""
    N = int(L.max()) + 1
    md = 'wrap' if wrap else 'nearest'
    pal = np.array(palette, np.float32) / 255
    w = np.array([p[3] if len(p) > 3 else 1 for p in palette], np.float32)
    pick = rng.choice(len(pal), size=N, p=w / w.sum())
    base_col = pal[pick][:, :3]
    base_col *= rng.uniform(0.92, 1.08, (N, 1)).astype(np.float32)
    base_h = rng.normal(0, 0.0018, N).astype(np.float32)
    rough_s = rng.uniform(*rough_range, N).astype(np.float32)
    chip_amt = rng.uniform(0, 1, N).astype(np.float32) ** 2
    # joints of uneven width, edges worn round, chipped here and there
    jwid = jw[0] + (jw[1] - jw[0]) * (0.5 + 0.5 * np.clip(tnoise(S, 90, rng, wrap), -1, 1))
    bev = bevel[0] + (bevel[1] - bevel[0]) * (0.5 + 0.5 * np.clip(tnoise(S, 140, rng, wrap), -1, 1))
    chip = np.maximum(0, fbm(S, 18, rng, 3, wrap) * 9 - 5) * chip_amt[L]
    de = d - chip
    e = (de - jwid) / bev
    prof = smooth(e) ** 0.8
    stone_m = de > jwid
    surf = 0.0014 * fbm(S, 60, rng, 4, wrap) + 0.0005 * fbm(S, 9, rng, 2, wrap)
    pits = np.clip(tnoise(S, 3, rng, wrap) - 2.0, 0, 1) * 0.0012
    joint_floor = -0.011 + 0.0012 * tnoise(S, 4, rng, wrap)
    top = base_h[L] + surf - pits
    h = joint_floor + (top - joint_floor) * prof
    # fine cracks: a random walk from inside some slabs, kept to their slab
    cr = Image.new('L', (S, S), 0)
    dr = ImageDraw.Draw(cr)
    for sid in range(N):
        if rng.random() > crack_frac:
            continue
        ys, xs = np.nonzero((L == sid) & (d > 30))
        if len(xs) == 0:
            continue
        k = rng.integers(len(xs))
        for branch in range(rng.integers(1, 3)):
            x, y = float(xs[k]), float(ys[k])
            a = rng.uniform(0, 2 * math.pi)
            pts = [(x, y)]
            for _ in range(rng.integers(12, 45)):
                a += rng.normal(0, 0.2)
                x += math.cos(a) * 6
                y += math.sin(a) * 6
                pts.append((x, y))
            wdt = int(rng.integers(1, 3))
            for ox in ((-S, 0, S) if wrap else (0,)):
                for oy in ((-S, 0, S) if wrap else (0,)):
                    dr.line([(p[0] + ox, p[1] + oy) for p in pts], fill=255, width=wdt)
    crack = np.asarray(cr, np.float32) / 255
    crack = ndi.gaussian_filter(crack, 0.6, mode=md) * stone_m
    h -= 0.004 * crack
    # albedo: each slab its own stone, mottled, with stains; worn edges and fresh chips a shade paler
    mott = 1 + 0.09 * fbm(S, 50, rng, 4, wrap) + 0.05 * fbm(S, 300, rng, 2, wrap)
    stain = 1 - 0.2 * np.clip(fbm(S, 220, rng, 3, wrap) - 0.4, 0, 1.5)
    speck = 1 + 0.06 * tnoise(S, 1.6, rng, wrap)
    col = base_col[L] * (mott * stain * speck)[..., None]
    edge_wear = (1 - smooth(e * 1.4)) * stone_m
    col *= (1 + 0.1 * edge_wear + 0.12 * np.clip(chip, 0, 1) * stone_m)[..., None]
    grit = (0.13 + 0.03 * tnoise(S, 2, rng, wrap))[..., None] * np.array([1.0, 0.96, 0.9], np.float32)
    jm = smooth((jwid + 1.5 - de) / 2.5)[..., None]
    col = col * (1 - jm) + grit * jm
    col *= (1 - 0.5 * crack)[..., None]
    # aged stone, not coloured tiles: pull every slab most of the way back to grey
    lum = col.mean(-1, keepdims=True)
    col = lum + (col - lum) * 0.7
    rough = rough_s[L] + 0.06 * fbm(S, 40, rng, 3, wrap) - 0.08 * np.clip(prof - 0.9, 0, 1) * 10 * 0.1
    rough = rough * (1 - jm[..., 0]) + 0.95 * jm[..., 0]
    rough = np.maximum(rough, 0.88 * crack)
    return h.astype(np.float32), np.clip(col, 0, 1), np.clip(rough, 0.05, 1)


def ao_from(h, pxm, wrap=True):
    md = 'wrap' if wrap else 'nearest'
    cav = ndi.gaussian_filter(h, 5, mode=md) - h
    cav2 = ndi.gaussian_filter(h, 22, mode=md) - h
    return np.clip(1 - np.maximum(cav, 0) * 70 - np.maximum(cav2, 0) * 25, 0.3, 1)


def normal_from(h, pxm, wrap=True):
    if wrap:
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * pxm)
        dr = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * pxm)
    else:
        dr, dx = np.gradient(h, pxm)
    n = np.stack([-dx, dr, np.ones_like(h)], -1)  # +Y = up the image (OpenGL)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n


def save(name, h, col, rough, pxm, wrap=True, metal=None):
    Image.fromarray((np.clip(col, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}_basecolor.png', optimize=True)
    Image.fromarray((np.clip(rough, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}_roughness.png', optimize=True)
    Image.fromarray((ao_from(h, pxm, wrap) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}_ao.png', optimize=True)
    n = normal_from(h, pxm, wrap)
    Image.fromarray(((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}_normal.png', optimize=True)
    lo, hi = float(h.min()), float(h.max())
    Image.fromarray(((h - lo) / (hi - lo) * 65535 + 0.5).astype(np.uint16)).save(f'{OUT}/{name}_height.png')
    HEIGHTS[name] = {'min_m': lo, 'max_m': hi, 'px_per_m': 1 / pxm}
    if metal is not None:
        Image.fromarray((np.clip(metal, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}_metallic.png', optimize=True)
    print('saved', name, f'height {lo * 1000:.1f}..{hi * 1000:.1f} mm')


# charcoal, slate, aged grey, warm grey, dark, pale grey, green-grey   (sRGB, weight)
PLAZA = [(64, 64, 66, 3), (66, 68, 72, 3), (79, 78, 76, 2), (73, 70, 67, 2), (56, 57, 60, 2), (87, 86, 85, 1), (67, 69, 67, 1)]
PATH = [(53, 54, 58, 3), (58, 60, 64, 3), (49, 50, 53, 2), (65, 65, 68, 1), (57, 56, 57, 2)]


def make_plaza():
    S, size = 2048, 6.0
    rng = np.random.default_rng(11)
    L, d = course_layout(S, size, (0.45, 0.85), (0.55, 1.45), 0.05, 3.5, 11)
    h, col, rough = stone(S, L, d, size / S, PLAZA, (0.66, 0.86), rng)
    save('plaza', h, col, rough, size / S)


def make_path():
    S, size = 2048, 4.0
    rng = np.random.default_rng(23)
    L, d = course_layout(S, size, (0.5, 0.75), (0.9, 1.8), 0.025, 4, 23)
    h, col, rough = stone(S, L, d, size / S, PATH, (0.6, 0.8), rng, crack_frac=0.25, jw=(3.0, 4.2), bevel=(12, 20))
    save('path', h, col, rough, size / S)


# ───────────────────────────── brass ─────────────────────────────

BRASS = np.array([122, 96, 58], np.float32) / 255
BRASS_HI = np.array([150, 120, 74], np.float32) / 255
PATINA = np.array([74, 78, 60], np.float32) / 255
GRIME = np.array([46, 40, 32], np.float32) / 255


def brass_look(S, mask, rng, wrap, edge_dist=None):
    """aged brass where mask: mottled, scratched, worn bright on top, patina and grime in the edges"""
    var = fbm(S, 60, rng, 4, wrap)
    wear = np.clip(fbm(S, 120, rng, 3, wrap) * 0.6 + 0.3, 0, 1)
    pat = np.clip(fbm(S, 40, rng, 4, wrap) - 0.35, 0, 1) * 1.4
    col = BRASS[None, None] * (1 + 0.12 * var)[..., None]
    col = col * (1 - wear[..., None] * 0.5) + BRASS_HI * (wear[..., None] * 0.5)
    if edge_dist is not None:
        pat = np.maximum(pat, smooth((6 - edge_dist) / 6) * 0.8)
    pat = np.clip(pat, 0, 1)
    col = col * (1 - pat[..., None]) + PATINA * pat[..., None]
    # scratches: thin bright lines in every direction
    sc = Image.new('L', (S, S), 0)
    dr = ImageDraw.Draw(sc)
    for _ in range(int(S * S / 6000)):
        x, y = rng.uniform(0, S, 2)
        a = rng.uniform(0, math.pi)
        ln = rng.uniform(8, 60)
        dr.line([(x, y), (x + math.cos(a) * ln, y + math.sin(a) * ln)], fill=int(rng.integers(40, 140)), width=1)
    scr = np.asarray(sc, np.float32) / 255
    col = col + scr[..., None] * 0.08 * (1 - pat[..., None])
    rough = 0.5 + 0.04 * var + 0.25 * pat - 0.1 * wear + 0.08 * scr
    metal = 1 - 0.55 * pat
    return np.clip(col, 0, 1), np.clip(rough, 0.2, 0.9), metal, mask


def make_brass():
    S, size = 1024, 1.0
    rng = np.random.default_rng(5)
    col, rough, metal, _ = brass_look(S, None, rng, True)
    h = 0.0002 * fbm(S, 30, rng, 3) - 0.00005 * np.clip(tnoise(S, 2, rng) - 2, 0, 1)
    save('brass', h, col, rough, size / S, metal=metal)


# ───────────────────────────── medallion ─────────────────────────────

def make_medallion():
    S, size = 3072, 12.0
    pxm = size / S
    rng = np.random.default_rng(77)
    c = (S - 1) / 2
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    X = (xx - c) * pxm
    Y = (c - yy) * pxm
    r = np.hypot(X, Y)
    th = np.arctan2(Y, X)
    # stone courses: (r0, r1, segments, angular offset as a fraction of a segment)
    courses = [(0.0, 0.86, 1, 0), (0.93, 2.36, 12, 0.5), (2.43, 3.30, 24, 0.0), (3.30, 4.16, 24, 0.5), (4.23, 5.56, 36, 0.25), (5.63, 6.2, 48, 0.0)]
    L = np.full((S, S), -1, np.int32)
    d = np.full((S, S), 0.0, np.float32)
    lab = 0
    for (r0, r1, n, off) in courses:
        m = (r >= r0) & (r < r1)
        dr_ = np.minimum(r - r0, r1 - r)
        if n == 1:
            L[m] = lab
            d[m] = dr_[m] / pxm
            lab += 1
            continue
        seg = 2 * math.pi / n
        t = (th + math.pi) / seg + off
        k = np.floor(t).astype(np.int32) % n
        da = np.minimum(t - np.floor(t), np.ceil(t) - t) * seg * r
        L[m] = lab + k[m]
        d[m] = (np.minimum(dr_, da)[m]) / pxm
        lab += n
    L[L < 0] = lab
    # the stone: a warmer, paler field inside the star, darker slate round it
    h, col, rough = stone(S, L, d, pxm, PATH, (0.6, 0.82), rng, wrap=False, crack_frac=0.3, jw=(2.4, 3.6), bevel=(8, 16))
    h2, col2, rough2 = stone(S, L, d, pxm, PLAZA, (0.62, 0.84), np.random.default_rng(78), wrap=False, crack_frac=0.3, jw=(2.4, 3.6), bevel=(8, 16))

    # ── the brass, drawn at 2x and filtered down: rings, star, rosette, scrolls ──
    SS = 2
    big = Image.new('L', (S * SS, S * SS), 0)
    dr = ImageDraw.Draw(big)
    P = lambda x, y: (c * SS + x / pxm * SS, c * SS - y / pxm * SS)

    def poly(pts, w):
        dr.line([P(*p) for p in pts], fill=255, width=max(1, int(w / pxm * SS)), joint='curve')

    # the star first: its field is filled to tint the stone, then the rings are cut over it
    star = Image.new('L', (S, S), 0)
    sd = ImageDraw.Draw(star)
    pts = []
    for k in range(32):
        a = k * math.pi / 16 + math.pi / 2
        rr = (4.12 if k % 4 == 0 else 3.25) if k % 2 == 0 else 2.62
        pts.append((rr * math.cos(a), rr * math.sin(a)))
    sd.polygon([(c + x / pxm, c - y / pxm) for x, y in pts], fill=255)
    starf = ndi.gaussian_filter(np.asarray(star, np.float32) / 255, 1.0) * (r > 2.42)
    poly(pts + [pts[0]], 0.05)
    # rays from the inner ring to the long points, thin
    for k in range(0, 32, 4):
        a = k * math.pi / 16 + math.pi / 2
        poly([(2.45 * math.cos(a), 2.45 * math.sin(a)), (4.1 * math.cos(a), 4.1 * math.sin(a))], 0.022)
    # the rosette: eight petals round a boss, each outlined
    pet = (r < 0.8 * (0.3 + 0.7 * np.abs(np.cos(4 * th)) ** 1.6)) & (r > 0.16)
    boss = r < 0.13
    # scrolls: eight lyres round the outer course, a small diamond between each pair
    for k in range(8):
        phi = k * math.pi / 4 + math.pi / 8
        u = np.array([math.cos(phi), math.sin(phi)])  # outward
        v = np.array([-math.sin(phi), math.cos(phi)])  # along the ring
        base = 4.3

        def at(a, b):
            p = u * (base + a) + v * b
            return (p[0], p[1])

        # a Victorian fleuron: a stem, a pair of C-scrolls springing from it and curling in, two small
        # reverse scrolls at its foot and a pointed leaf at its tip
        poly([at(0.04, 0), at(0.78, 0)], 0.038)
        for s in (-1, 1):
            def spiral(cb, ca, r0, turns, start, w, n=70):
                sp = []
                for i in range(n):
                    t = i / (n - 1)
                    ang = start - s * t * turns * 2 * math.pi
                    rad = r0 * (0.18 ** t)
                    sp.append(at(ca + rad * math.sin(ang), s * cb + rad * math.cos(ang) * s))
                poly(sp, w)
            # the big scroll: from the stem, up and out, round and in
            spiral(0.3, 0.5, 0.3, 1.15, math.pi, 0.034)
            # the small one at the foot, turning the other way
            spiral(0.17, 0.16, 0.14, 1.0, math.pi, 0.026)
            poly([at(0.78, 0), at(0.94, s * 0.13), at(1.14, 0)], 0.026)
        # the diamond between two lyres
        phi2 = phi + math.pi / 8
        u2 = np.array([math.cos(phi2), math.sin(phi2)])
        v2 = np.array([-math.sin(phi2), math.cos(phi2)])
        q = lambda a, b: tuple(u2 * (4.9 + a) + v2 * b)
        poly([q(-0.28, 0), q(0, 0.14), q(0.28, 0), q(0, -0.14), q(-0.28, 0)], 0.03)
    brass = np.asarray(big.resize((S, S), Image.LANCZOS), np.float32) / 255
    # the rings, exact and antialiased (drawn as arrays, not over the lines)
    for (r0, r1) in [(0.86, 0.93), (2.36, 2.43), (4.16, 4.23), (5.56, 5.63)]:
        brass = np.maximum(brass, np.clip(0.5 + np.minimum(r - r0, r1 - r) / pxm, 0, 1))
    brass = np.maximum(brass, pet.astype(np.float32))
    brass = np.maximum(brass, boss.astype(np.float32))
    # petals are outlined: a dark groove round each, inside the brass
    pet_edge = ndi.binary_dilation(pet, iterations=2) & ~ndi.binary_erosion(pet, iterations=3)
    brass = np.clip(brass, 0, 1)
    bm = brass > 0.5
    edist = ndi.distance_transform_edt(bm).astype(np.float32)

    # stone: tinted inside the star, set down round every brass inlay (a dark caulked groove)
    t = starf[..., None]
    col_s = col * (1 - t) + col2 * t * np.array([1.08, 1.04, 0.98], np.float32)
    rough_s = rough * (1 - t[..., 0]) + rough2 * t[..., 0]
    h_s = h * (1 - t[..., 0]) + h2 * t[..., 0]
    near = ndi.distance_transform_edt(~bm).astype(np.float32)
    groove = smooth((3.0 - near) / 2.0) * (~bm)
    h_s = h_s - 0.003 * groove
    col_s = col_s * (1 - 0.6 * groove)[..., None]

    bcol, brough, bmetal, _ = brass_look(S, bm, rng, False, edist)
    bh = 0.0008 + 0.0002 * fbm(S, 30, rng, 3, False)
    bh = bh - 0.0012 * pet_edge
    a = brass[..., None]
    col_f = col_s * (1 - a) + bcol * a
    col_f = col_f * (1 - 0.5 * pet_edge[..., None])
    rough_f = rough_s * (1 - a[..., 0]) + brough * a[..., 0]
    h_f = h_s * (1 - a[..., 0]) + bh * a[..., 0]
    metal = bmetal * a[..., 0]
    save('medallion', h_f, col_f, rough_f, pxm, wrap=False, metal=metal)


# ───────────────────────────── puddles and damp ─────────────────────────────

def make_masks():
    S = 512
    for i in range(4):
        rng = np.random.default_rng(100 + i)
        yy, xx = np.mgrid[0:S, 0:S] / (S - 1) * 2 - 1
        rr = np.hypot(xx * rng.uniform(0.8, 1.2), yy * rng.uniform(0.8, 1.2))
        n = fbm(S, 90, rng, 4, False)
        f = 1 - rr + 0.28 * n
        puddle = smooth((f - 0.42) / 0.05)
        Image.fromarray((puddle * 255).astype(np.uint8)).save(f'{OUT}/puddle_{i}_mask.png', optimize=True)
        wet = smooth((f - 0.15) / 0.45) * (0.75 + 0.25 * fbm(S, 25, rng, 3, False))
        Image.fromarray((np.clip(wet, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/wet_{i}_mask.png', optimize=True)
    print('saved masks')


if __name__ == '__main__':
    only = set(sys.argv[2:])
    for name, fn in [('plaza', make_plaza), ('path', make_path), ('brass', make_brass), ('medallion', make_medallion), ('masks', make_masks)]:
        if not only or name in only:
            fn()
    prev = {}
    if os.path.exists(f'{OUT}/heights.json'):
        prev = json.load(open(f'{OUT}/heights.json'))
    prev.update(HEIGHTS)
    json.dump(prev, open(f'{OUT}/heights.json', 'w'), indent=1)
