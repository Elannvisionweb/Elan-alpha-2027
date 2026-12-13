"""
Turns the 2D design files in design-refs/hero-2027/ into what the 3D stage needs:

  public/assets/design/   title.svg, logo.webp, signpost.webp, clown-head.webp,
                          clown-tongue.webp, ticket-paper.webp, ringmaster.webp
  src/three/art/          title.json (letter outlines), signpost.json (part outlines
                          and painted bulb positions), clown.json (eyes, nose)

Run again only if the design art changes:  python scripts/prep-design-art.py
Needs Pillow, numpy, scipy and contourpy.
"""
import json
from pathlib import Path

import contourpy
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design-refs' / 'hero-2027'
PUB = ROOT / 'public' / 'assets' / 'design'
ART = ROOT / 'src' / 'three' / 'art'
PUB.mkdir(parents=True, exist_ok=True)
ART.mkdir(parents=True, exist_ok=True)


def rdp(points, eps):
    """Ramer–Douglas–Peucker on an open polyline."""
    keep = np.zeros(len(points), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        seg = points[b] - points[a]
        norm = np.hypot(*seg)
        rel = points[a + 1 : b] - points[a]
        d = np.abs(seg[0] * rel[:, 1] - seg[1] * rel[:, 0]) / norm if norm > 0 else np.hypot(rel[:, 0], rel[:, 1])
        i = int(np.argmax(d))
        if d[i] > eps:
            m = a + 1 + i
            keep[m] = True
            stack += [(a, m), (m, b)]
    return points[keep]


def signed_area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def point_in(pt, poly):
    x, y = pt
    px, py = poly[:, 0], poly[:, 1]
    qx, qy = np.roll(px, -1), np.roll(py, -1)
    hit = ((py > y) != (qy > y)) & (x < (qx - px) * (y - py) / (qy - py + 1e-12) + px)
    return int(hit.sum()) % 2 == 1


def trace(field, level=0.5, eps=0.8, min_area=30):
    """Closed contours of a scalar field → [(outer, [holes])] in pixel coordinates (y down)."""
    gen = contourpy.contour_generator(z=field)
    loops = []
    for c in gen.lines(level):
        if len(c) < 8 or np.hypot(*(c[0] - c[-1])) > 1e-6:
            continue
        s = rdp(c, eps)
        if len(s) > 3 and abs(signed_area(s)) > min_area:
            loops.append(s[:-1])
    loops.sort(key=lambda l: -abs(signed_area(l)))
    shapes = []
    for loop in loops:
        for outer, holes in shapes:
            if point_in(loop[0], outer):
                holes.append(loop)
                break
        else:
            shapes.append((loop, []))
    return shapes


def rounded(arr, k, digits=4):
    return [[round(float(x) * k, digits), round(float(y) * k, digits)] for x, y in arr]


def enlarge(img, size):
    """2x upscale with an unsharp mask, so painted line work stays crisp in the 3D scene."""
    rgb, a = img.convert('RGB').resize(size, Image.LANCZOS), img.getchannel('A').resize(size, Image.LANCZOS)
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=2.2, percent=85, threshold=2))
    rgb.putalpha(a)
    return rgb


def biggest(mask):
    lab, n = ndi.label(mask)
    if n == 0:
        return mask
    sizes = ndi.sum(mask, lab, range(1, n + 1))
    return lab == 1 + int(np.argmax(sizes))


def bleed(rgb, mask):
    """Copy the nearest inside colour outward, so the edge of a cut-out never shows white."""
    idx = ndi.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]]


# ───────────── title lettering → vector outlines ─────────────
def title():
    im = Image.open(SRC / 'title.jpg').convert('RGB')
    a = np.asarray(im).astype(float)
    face = np.array([228.0, 198.0, 172.0])
    score = np.clip(1 - np.linalg.norm(a - face, axis=2) / 46, 0, 1)
    h, w = score.shape
    S = 6
    big = np.asarray(Image.fromarray((score * 255).astype('uint8')).resize((w * S, h * S), Image.BICUBIC)).astype(float) / 255
    big = ndi.gaussian_filter(big, 2.2)
    big = np.pad(big, 4)
    shapes = trace(big, 0.5, eps=1.1, min_area=1500)
    shapes.sort(key=lambda s: s[0][:, 0].min())
    all_pts = np.vstack([s[0] for s in shapes])
    x0, y0 = all_pts.min(axis=0)
    x1, y1 = all_pts.max(axis=0)
    H = y1 - y0
    k = 1 / H
    letters = []
    paths = []
    for outer, holes in shapes:
        o = outer - [x0, y1]
        o[:, 1] *= -1
        hs = []
        for hole in holes:
            q = hole - [x0, y1]
            q[:, 1] *= -1
            hs.append(q)
        letters.append({'outer': rounded(o, k), 'holes': [rounded(q, k) for q in hs]})
        for loop in [outer, *holes]:
            q = loop - [x0, y0]
            paths.append('M' + 'L'.join(f'{px:.1f} {py:.1f}' for px, py in q) + 'Z')
    data = {'aspect': round(float((x1 - x0) / H), 4), 'letters': letters}
    (ART / 'title.json').write_text(json.dumps(data, separators=(',', ':')))
    vw, vh = x1 - x0, y1 - y0
    (PUB / 'title.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw:.0f} {vh:.0f}"><path fill="#e3c4ab" fill-rule="evenodd" d="{"".join(paths)}"/></svg>'
    )
    print('title', len(letters), 'letters', sum(len(l['outer']) for l in letters), 'points')


# ───────────── logo → transparent ─────────────
def logo():
    a = np.asarray(Image.open(SRC / 'logo.jpg').convert('RGB')).astype(float)
    alpha = np.clip((255 - a.mean(axis=2)) / (255 - 203), 0, 1)
    rgba = np.dstack([np.full(alpha.shape, 227), np.full(alpha.shape, 196), np.full(alpha.shape, 171), alpha * 255]).astype('uint8')
    im = Image.fromarray(rgba, 'RGBA').resize((a.shape[1] * 2, a.shape[0] * 2), Image.LANCZOS)
    im = im.crop(im.getbbox())
    im.save(PUB / 'logo.webp', quality=92, method=6, exact=True)
    print('logo', im.size)


# ───────────── signpost → board, two arrows and the pointing hand ─────────────
SIGN_CROP = (790, 100, 1325, 927)  # left, top, right, bottom
POST = (1018, 1077)  # painted post, rebuilt as a real cylinder in 3D
GAPS = [(424, 452), (586, 600), (724, 744), (878, 927)]  # rows where only the post is visible
PANEL = (902, 196, 1188, 366)  # the purple panel's lettering area


def signpost():
    rgb = np.asarray(Image.open(SRC / 'signpost.jpg').convert('RGB')).copy()
    a = rgb.astype(float)
    near_white = a.min(axis=2) > 232
    lab, _ = ndi.label(near_white)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, border[border > 0])
    solid = biggest(ndi.binary_opening(~bg, iterations=2))
    solid = ndi.binary_fill_holes(solid)

    # the panel's lettering comes off; the countdown is drawn live on top in the browser
    l, t, r, b = PANEL
    panel = rgb[t:b, l:r].astype(float)
    purple = (panel[..., 0] < 112) & (panel[..., 1] < 48) & (panel[..., 2] > 58)
    purple = ndi.binary_erosion(purple, iterations=2)
    keep = np.zeros(panel.shape[:2], bool)
    yy, xx = np.mgrid[0 : b - t, 0 : r - l]
    # a rounded window, so the frame and bulbs around the panel stay untouched
    keep = ((xx - (r - l) / 2) / ((r - l) / 2)) ** 7 + ((yy - (b - t) / 2) / ((b - t) / 2)) ** 7 < 1
    filled = bleed(panel, purple)
    filled = ndi.gaussian_filter(filled, (9, 9, 0))
    soft = ndi.gaussian_filter(keep.astype(float), 3)[..., None]
    rgb[t:b, l:r] = (filled * soft + panel * (1 - soft)).astype('uint8')

    # separate the signs by cutting the post out of the gaps between them
    parts_mask = solid.copy()
    for y0, y1 in GAPS:
        parts_mask[y0:y1, POST[0] - 4 : POST[1] + 4] = False
    lab, n = ndi.label(ndi.binary_opening(parts_mask, iterations=1))
    sizes = ndi.sum(parts_mask, lab, range(1, n + 1))
    order = [i + 1 for i in np.argsort(-sizes)[:4]]
    tops = sorted(order, key=lambda i: np.where(lab == i)[0].min())
    names = ['board', 'about', 'theme', 'pronite']
    cl, ct, cr, cb = SIGN_CROP
    cw, chh = cr - cl, cb - ct
    out = {'crop': [cw, chh], 'post': [(POST[0] + POST[1]) / 2 - cl, POST[1] - POST[0]], 'parts': {}}

    # the painted bulbs, so real glowing bulbs can sit exactly on them
    bright = (a[..., 0] > 225) & (a[..., 1] > 165) & (a[..., 2] < 150)
    red = (a[..., 0] > 195) & (a[..., 1] < 85) & (a[..., 2] < 95)
    for name, i in zip(names, tops):
        m = ndi.binary_erosion(lab == i, iterations=2)
        m = biggest(m)
        ys, xs = np.where(m)
        field = np.pad(ndi.gaussian_filter(m.astype(float), 1.3), 2)
        shapes = trace(field, 0.5, eps=0.55, min_area=500)
        outer, holes = shapes[0]
        outer = outer - 2
        holes = [h - 2 for h in holes]
        bulbs = []
        for colour, mask in (('y', bright), ('r', red)):
            lb, k = ndi.label(mask & ndi.binary_dilation(m, iterations=3))
            for c in range(1, k + 1):
                yy, xx = np.where(lb == c)
                area, bw, bh = len(xx), np.ptp(xx) + 1, np.ptp(yy) + 1
                if 7 <= area <= 180 and 0.5 < bw / bh < 2 and max(bw, bh) <= 18:
                    bulbs.append([round(float(xx.mean()) - cl, 1), round(float(yy.mean()) - ct, 1), colour])
        out['parts'][name] = {
            'bbox': [int(xs.min()) - cl, int(ys.min()) - ct, int(xs.max()) - cl, int(ys.max()) - ct],
            'outer': rounded(outer - [cl, ct], 1, 1),
            'holes': [rounded(h - [cl, ct], 1, 1) for h in holes],
            'bulbs': bulbs,
        }
        print(name, out['parts'][name]['bbox'], len(outer), 'pts', len(bulbs), 'bulbs')
    (ART / 'signpost.json').write_text(json.dumps(out, separators=(',', ':')))

    alpha = (ndi.gaussian_filter(solid.astype(float), 0.8) * 255).astype('uint8')
    img = np.dstack([bleed(rgb, ndi.binary_erosion(solid, iterations=1)), alpha])[ct:cb, cl:cr]
    enlarge(Image.fromarray(img, 'RGBA'), (cw * 2, chh * 2)).save(PUB / 'signpost.webp', quality=94, method=6, exact=True)


# ───────────── clown → head + tongue ─────────────
def clown():
    im = Image.open(SRC / 'clown.png').convert('RGBA')
    a = np.asarray(im).astype(float)
    solid = biggest(a[..., 3] > 40)
    h, w = solid.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red_spring = (r > 90) & (g < 70) & (b < 80)
    head = solid & (yy < 372) & ~((yy > 346) & red_spring & (xx > 235) & (xx < 372))
    head = biggest(ndi.binary_opening(head, iterations=1))
    ys, xs = np.where(head)
    box = (int(xs.min()) - 6, int(ys.min()) - 6, int(xs.max()) + 7, int(ys.max()) + 7)
    rgb = np.asarray(im.convert('RGB'))
    alpha = (ndi.gaussian_filter(head.astype(float), 0.7) * 255).astype('uint8')
    out = np.dstack([bleed(rgb, ndi.binary_erosion(head)), alpha])[box[1] : box[3], box[0] : box[2]]
    bw, bh = box[2] - box[0], box[3] - box[1]
    enlarge(Image.fromarray(out, 'RGBA'), (bw * 2, bh * 2)).save(PUB / 'clown-head.webp', quality=95, method=6, exact=True)

    pink = (r > 200) & (g > 80) & (g < 185) & (b > 90) & (b < 190) & (yy > 235) & (xx > 215) & (xx < 305)
    tongue = ndi.binary_dilation(biggest(ndi.binary_opening(pink, iterations=1)), iterations=4) & solid
    ty, tx = np.where(tongue)
    tb = (int(tx.min()) - 3, int(ty.min()) - 3, int(tx.max()) + 4, int(ty.max()) + 4)
    talpha = (ndi.gaussian_filter(tongue.astype(float), 0.7) * 255).astype('uint8')
    tout = np.dstack([bleed(rgb, ndi.binary_erosion(tongue)), talpha])[tb[1] : tb[3], tb[0] : tb[2]]
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    enlarge(Image.fromarray(tout, 'RGBA'), (tw * 2, th * 2)).save(PUB / 'clown-tongue.webp', quality=95, method=6, exact=True)

    eye = (r > 215) & (g > 195) & (b < 170) & (yy > 150) & (yy < 215)
    lab, n = ndi.label(eye)
    sizes = ndi.sum(eye, lab, range(1, n + 1))
    eyes = []
    for i in np.argsort(-sizes)[:2] + 1:
        ey, ex = np.where(lab == i)
        eyes.append([round(float(ex.mean()) - box[0], 1), round(float(ey.mean()) - box[1], 1)])
    nose = (r > 95) & (g < 55) & (b < 60) & (yy > 165) & (yy < 225) & (xx > 215) & (xx < 285)
    ny, nx = np.where(biggest(nose))
    data = {
        'head': [bw, bh],
        'eyes': eyes,
        'nose': [round(float(nx.mean()) - box[0], 1), round(float(ny.mean()) - box[1], 1), round(float(np.ptp(nx) + 1) / 2, 1)],
        'tongue': {'box': [tb[0] - box[0], tb[1] - box[1], tw, th]},
    }
    (ART / 'clown.json').write_text(json.dumps(data))
    print('clown', data)


# ───────────── ticket → clean paper + ringmaster stub ─────────────
def ticket():
    src = Image.open(SRC / 'mock-about-ticket.jpg').convert('RGB')
    a = np.asarray(src).astype(float)
    # lift the lettering off the paper: dark pixels are refilled from the paper around them
    x0, y0, x1, y1 = 90, 28, 1290, 692
    region = a[y0:y1, x0:x1]
    ink = ndi.binary_dilation(region.mean(axis=2) < 150, iterations=4)
    paper = bleed(region, ~ink)
    smooth = ndi.gaussian_filter(paper, (5, 5, 0))
    soft = ndi.gaussian_filter(ink.astype(float), 2.5)[..., None]
    clean = paper * (1 - soft) + smooth * soft
    Image.fromarray(clean.astype('uint8')).save(PUB / 'ticket-paper.webp', quality=82, method=6)

    # the stub with the ringmaster: everything right of the perforation; white becomes transparent
    px = 1336
    stub = a[:, px:]
    white = stub.min(axis=2) > 236
    lab, _ = ndi.label(white)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, -1], lab[:, 0]]))
    gone = np.isin(lab, edge[edge > 0])
    alpha = 255 - (ndi.gaussian_filter(gone.astype(float), 0.8) * 255).astype('uint8')
    Image.fromarray(np.dstack([stub.astype('uint8'), alpha]), 'RGBA').save(PUB / 'ringmaster.webp', quality=88, method=6, exact=True)
    print('ticket stub', stub.shape)


def about_lettering():
    a = np.asarray(Image.open(SRC / 'mock-about-ticket.jpg').convert('L')).astype(float)[66:168, 100:840]
    h, w = a.shape
    S = 4
    big = np.asarray(Image.fromarray(a.astype('uint8')).resize((w * S, h * S), Image.BICUBIC)).astype(float)
    field = np.pad(ndi.gaussian_filter(np.clip((150 - big) / 70, 0, 1), 1.5), 4)
    shapes = trace(field, 0.5, eps=0.9, min_area=300)
    pts = np.vstack([s[0] for s in shapes])
    x0, y0 = pts.min(axis=0)
    x1, y1 = pts.max(axis=0)
    d = ''.join('M' + 'L'.join(f'{px:.1f} {py:.1f}' for px, py in loop - [x0, y0]) + 'Z' for o, hs in shapes for loop in [o, *hs])
    (PUB / 'about-title.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {x1 - x0:.0f} {y1 - y0:.0f}" preserveAspectRatio="none"><path fill-rule="evenodd" d="{d}"/></svg>')
    print('about lettering aspect', round(float((x1 - x0) / (y1 - y0)), 3))


title()
about_lettering()
logo()
signpost()
clown()
ticket()
