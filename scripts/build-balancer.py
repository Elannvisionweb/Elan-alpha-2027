"""
Cuts the second act's painting (the three-faced clown in a handstand on a ball, design-refs/cast/balancer/balancer.png)
into depth layers for its projection (src/three/show/Balancer.tsx), the way scripts/build-layers.py does for the
other three: the client's own pixels under hand-drawn masks, with the paint nobody could see before (the ball under
the glove, the waist under the legs, the shirt under the hat) inpainted from the paint around it.

Layers: ball (rolls under him), legBack and legFront (scissor and kick on the hip), body (torso, the standing arm and
the glove on the ball) and head (the hat, its three faces and the free hand with its bell).

Outputs
  public/assets/cast/layers/balancer/<layer>-{2048,1024}.webp and silhouette.webp
  src/three/show/castLayers.json  ->  "balancer": aspect, layer rects and depths, pivots, eyes, ball
  shots/v4-cast/layers-balancer.jpg  a sheet: every layer, the stack and two test poses

  python scripts/build-balancer.py      (needs numpy, Pillow and opencv)
"""
import importlib.util
import json
import os

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
spec = importlib.util.spec_from_file_location('build_layers', os.path.join(ROOT, 'scripts', 'build-layers.py'))
BL = importlib.util.module_from_spec(spec)
spec.loader.exec_module(BL)

ID = 'balancer'
SRC = os.path.join(ROOT, 'design-refs', 'cast', 'balancer', 'balancer.png')
SIZES = [2048, 1024]
ORDER = ['ball', 'legBack', 'legFront', 'body', 'head']

# everything below is in the source painting's pixels (800 x 1421)
BALL = {'c': (425, 1160), 'r': 199}
LEG_FRONT = [(128, 445), (232, 438), (252, 392), (296, 328), (356, 318), (424, 330), (452, 452), (452, 532), (402, 540),
             (362, 505), (330, 462), (292, 474), (264, 522), (238, 534), (128, 520)]
LEG_BACK = [(412, 112), (545, 112), (545, 248), (604, 316), (616, 470), (574, 522), (512, 552), (452, 540), (452, 452),
            (424, 330), (466, 300), (436, 276), (400, 252)]
HEAD = [(128, 700), (172, 598), (258, 552), (332, 550), (378, 584), (372, 640), (398, 660), (426, 690), (424, 742),
        (418, 800), (392, 816), (384, 848), (340, 854), (312, 840), (246, 846), (246, 904), (186, 904), (166, 842), (128, 772)]
# the ball's seam that runs from the pole button up under the glove (its start, and its direction as painted)
SEAM = {'from': (378, 1013), 'dir': (-45, -77)}
# the glove on the ball (refined by colour: not the ball's orange)
HAND_BOX = (352, 918, 476, 1016)
PIVOTS = {
    'contact': (414, 992),   # where the glove meets the top of the ball: he balances on this point
    'hips': (452, 536),
    'neck': (416, 716),
    'ball': BALL['c'],
}
# the two faces whose red eyes blink: the middle face and the top mask (centre x, y, half width, half height)
EYES = [(375, 766, 15, 13), (394, 688, 12, 11)]
Z = {'ball': 0.1, 'legBack': 0.06, 'legFront': 0.14, 'body': 0.22, 'head': 0.34}


def main():
    im = Image.open(SRC).convert('RGBA')
    a0 = np.asarray(im)[..., 3]
    ys, xs = np.where(a0 > 20)
    pad = 24
    x0, x1 = max(0, xs.min() - pad), min(im.width, xs.max() + pad)
    y0, y1 = max(0, ys.min() - pad), ys.max() + 2
    crop = np.asarray(im.crop((x0, y0, x1, y1))).astype(np.float32) / 255
    rgb, A = crop[..., :3].copy(), crop[..., 3].copy()
    A = np.where(cv2.GaussianBlur(A, (0, 0), 2) < 0.06, 0, A).astype(np.float32)
    H, W = A.shape
    sh = (H, W)
    uv = lambda p: ((p[0] - x0) / W, (p[1] - y0) / H)
    polys = lambda pts: [uv(p) for p in pts]

    hard = {
        'legFront': BL.poly_mask(sh, polys(LEG_FRONT), 0),
        'legBack': BL.poly_mask(sh, polys(LEG_BACK), 0),
        'head': BL.poly_mask(sh, polys(HEAD), 0),
    }
    # the glove: inside its box, the white glove and yellow cuff, and the black ink only where it touches them
    # (the ball's own outline and seams are not the glove)
    hsv = cv2.cvtColor(np.uint8(rgb * 255), cv2.COLOR_RGB2HSV).astype(np.float32)
    box = np.zeros(sh, np.float32)
    bx0, by0, bx1, by1 = HAND_BOX
    box[by0 - y0:by1 - y0, bx0 - x0:bx1 - x0] = 1
    orange = (hsv[..., 0] >= 4) & (hsv[..., 0] <= 30) & (hsv[..., 1] > 60) & (hsv[..., 2] > 110)
    inky = hsv[..., 2] < 90
    glove = ((~orange) & (~inky) & (box > 0) & (A > 0.5)).astype(np.uint8)
    glove = cv2.morphologyEx(glove, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    glove = cv2.morphologyEx(glove, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    near = cv2.dilate(glove, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    hand = np.maximum(glove, (near > 0) & inky & (box > 0) & (A > 0.5)).astype(np.float32)
    hand = BL.grow(hand, 3)
    cx, cy = uv(BALL['c'])
    R = BALL['r'] / H
    ball_disc = BL.disc(sh, (cx, cy), R)
    hard['ball'] = np.clip(BL.disc(sh, (cx, cy), R + 3 / H) * (1 - hand), 0, 1)

    soft = {k: cv2.GaussianBlur(v, (0, 0), 1.2) for k, v in hard.items()}
    layers = {}

    # the ball: whole. Under the glove the ball's own surface is filled from the orange round it (smooth: there is
    # nothing under a glove on the pole of a beach ball but paint), and its outline drawn back along the rim
    hole = (hand > 0.5) & (ball_disc > 0.02)
    hole8 = cv2.dilate(hole.astype(np.uint8), np.ones((3, 3), np.uint8))
    # fill only from the ball's own orange: the paper outside the rim and the glove are both unknown
    unknown = np.maximum(hole8, ((ball_disc < 0.98) | (A < 0.5)).astype(np.uint8))
    filled = cv2.inpaint(np.uint8(np.clip(rgb * 255, 0, 255)), unknown, 25, cv2.INPAINT_TELEA).astype(np.float32) / 255
    filled = cv2.GaussianBlur(filled, (0, 0), 3)
    hm = cv2.GaussianBlur(hole8.astype(np.float32), (0, 0), 1.0)[..., None]
    ball_rgb = rgb * (1 - hm) + filled * hm
    # ink drawn back where the glove hid it: the rim, and the seam from the pole button up to the rim
    ink = np.zeros(sh, np.float32)
    sc = lambda x, y: (int(round((x - x0) * 16)), int(round((y - y0) * 16)))
    cv2.circle(ink, sc(*BALL['c']), int((BALL['r'] - 2) * 16), 1.0, 3, cv2.LINE_AA, 4)
    bx, by = SEAM['from']
    dx, dy = SEAM['dir']
    n = (dx * dx + dy * dy) ** 0.5
    cv2.line(ink, sc(bx, by), sc(bx + dx / n * 120, by + dy / n * 120), 1.0, 3, cv2.LINE_AA, 4)
    ink = cv2.GaussianBlur(ink, (0, 0), 0.7) * cv2.GaussianBlur(hole8.astype(np.float32), (0, 0), 3) * ball_disc
    ball_rgb = ball_rgb * (1 - ink[..., None]) + np.array([0.06, 0.04, 0.04], np.float32) * ink[..., None]
    ball_a = ball_disc * np.where(hole8 > 0, 1.0, np.maximum(A, 0))
    layers['ball'] = (ball_rgb, np.clip(ball_a, 0, 1))

    # the legs: the front one exactly its mask; the back one carries on under the front one, inpainted there
    layers['legFront'] = (rgb, A * soft['legFront'])
    under = BL.grow(hard['legBack'], 16) * hard['legFront'] * A
    back_rgb = BL.inpaint(rgb, ((hard['legBack'] > 0.5) & (A > 0.5)).astype(np.float32), cv2.GaussianBlur(under, (0, 0), 1.2))
    back_rgb = back_rgb * (1 - 0.25 * cv2.GaussianBlur(under, (0, 0), 6)[..., None])
    layers['legBack'] = (back_rgb, np.maximum(A * soft['legBack'], under))

    # the head: exactly its mask
    layers['head'] = (rgb, A * soft['head'])

    # the body: everything left, and a band of itself carried on under the moving parts (inpainted, a little darker)
    moving = cv2.GaussianBlur(np.maximum.reduce([hard['legFront'], hard['legBack'], hard['head']]), (0, 0), 1.2)
    removed = cv2.GaussianBlur(np.maximum.reduce(list(hard.values())), (0, 0), 1.2)
    core = A * (1 - removed)
    band = BL.grow((core > 0.5).astype(np.float32), 18) * moving * A
    body_rgb = BL.inpaint(rgb, (core > 0.5).astype(np.float32), band)
    body_rgb = body_rgb * (1 - 0.3 * cv2.GaussianBlur(band, (0, 0), 10)[..., None])
    layers['body'] = (body_rgb, np.maximum(core, band))

    out_dir = os.path.join(ROOT, 'public', 'assets', 'cast', 'layers', ID)
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, f))
    sil = cv2.GaussianBlur(A, (0, 0), 5)
    sil = cv2.resize(sil, (round(W * 512 / H), 512), interpolation=cv2.INTER_AREA)
    Image.fromarray(np.uint8(np.clip(sil, 0, 1) * 255), 'L').convert('RGB').save(os.path.join(out_dir, 'silhouette.webp'), 'WEBP', quality=90)

    meta = {
        'kind': 'balancer',
        'aspect': round(W / H, 4),
        'layers': [],
        'pivots': {k: [round(uv(v)[0], 4), round(uv(v)[1], 4)] for k, v in PIVOTS.items()},
        'ballR': round(BALL['r'] / H, 4),
        'eyes': [[round(uv((e[0], e[1]))[0], 4), round(uv((e[0], e[1]))[1], 4), round(e[2] / W, 4), round(e[3] / H, 4)] for e in EYES],
    }
    for name in ORDER:
        c, a = layers[name]
        a = np.clip(a, 0, 1)
        yy, xx = np.where(a > 2 / 255)
        p = 8
        lx0, lx1 = max(0, xx.min() - p), min(W, xx.max() + p + 1)
        ly0, ly1 = max(0, yy.min() - p), min(H, yy.max() + p + 1)
        lx1 = min(W, lx0 + (lx1 - lx0 + 3) // 4 * 4)
        ly1 = min(H, ly0 + (ly1 - ly0 + 3) // 4 * 4)
        cc = BL.bleed(c[ly0:ly1, lx0:lx1], a[ly0:ly1, lx0:lx1])
        ca = a[ly0:ly1, lx0:lx1]
        for S in SIZES:
            # the source is only 1240 px tall: the 2048 size is an upscale (smooth, no new detail), kept for parity
            s = S / H
            w, h = max(4, round((lx1 - lx0) * s)), max(4, round((ly1 - ly0) * s))
            interp = cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC
            cs = np.clip(cv2.resize(cc, (w, h), interpolation=interp), 0, 1)
            as_ = np.clip(cv2.resize(ca, (w, h), interpolation=interp), 0, 1)
            pm = cs * as_[..., None]
            img = np.concatenate([np.uint8(np.round(pm * 255)), np.uint8(np.round(as_ * 255))[..., None]], axis=2)
            Image.fromarray(img, 'RGBA').save(os.path.join(out_dir, f'{name}-{S}.webp'), 'WEBP', quality=92, alpha_quality=100, method=6)
        meta['layers'].append({'name': name, 'rect': [round(lx0 / W, 5), round(ly0 / H, 5), round(lx1 / W, 5), round(ly1 / H, 5)], 'z': Z[name]})

    sheet(layers, meta, H, W)
    path = os.path.join(ROOT, 'src', 'three', 'show', 'castLayers.json')
    allm = json.load(open(path, encoding='utf-8'))
    allm[ID] = meta
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(allm, f, indent=1)
    print(ID, [l['name'] for l in meta['layers']], 'aspect', meta['aspect'])


def sheet(layers, meta, H, W):
    s = 640 / H
    w = int(W * s)
    yy, xx = np.mgrid[0:640, 0:w]
    chk = lambda: np.dstack([0.25 + 0.1 * ((yy // 16 + xx // 16) % 2)] * 3).astype(np.float32)
    small = lambda c, a: (cv2.resize(c, (w, 640), interpolation=cv2.INTER_AREA), cv2.resize(a, (w, 640), interpolation=cv2.INTER_AREA))
    piv = {k: (v[0] * w, v[1] * 640) for k, v in meta['pivots'].items()}
    tiles = []
    for name in ORDER:
        c, a = small(*layers[name])
        t = chk() * (1 - a[..., None]) + c * a[..., None]
        tiles.append(t)

    def rot(c, deg):
        return np.vstack([cv2.getRotationMatrix2D(c, deg, 1), [0, 0, 1]])

    def compose(roll, lean, kick):
        out = chk()
        R = meta['ballR'] * 640
        shift = np.array([[1, 0, -R * np.radians(roll)], [0, 1, 0], [0, 0, 1]])
        for name in ORDER:
            c, a = small(*layers[name])
            if name == 'ball':
                M = shift @ rot(piv['ball'], roll)
            else:
                M = shift @ rot(piv['contact'], lean)
                if name == 'legFront':
                    M = M @ rot(piv['hips'], kick)
                if name == 'legBack':
                    M = M @ rot(piv['hips'], -kick)
            cw = cv2.warpAffine(c, M[:2], (w, 640))
            aw = cv2.warpAffine(a, M[:2], (w, 640))
            out = out * (1 - aw[..., None]) + cw * aw[..., None]
        return out

    tiles += [compose(0, 0, 0), compose(12, -6, 8), compose(-12, 6, -8)]
    row = np.concatenate(tiles, axis=1)
    os.makedirs(os.path.join(ROOT, 'shots', 'v4-cast'), exist_ok=True)
    cv2.imwrite(os.path.join(ROOT, 'shots', 'v4-cast', 'layers-balancer.jpg'), np.uint8(np.clip(row[..., ::-1] * 255, 0, 255)), [cv2.IMWRITE_JPEG_QUALITY, 88])


if __name__ == '__main__':
    main()
