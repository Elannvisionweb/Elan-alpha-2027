"""Inside the big top, step 1 of 2: cut the side performers out of the user's art and give each a depth map.

  python scripts/inside-models.py            (then: blender -b -P scripts/blender/inside_performers.py)

Source: design-refs/inside-layers/side.png (4096 x 2304, transparent; from "side 1.svg" in Downloads).
Everything in that layer touches, so each figure is cut with a hand-drawn outline in the layer's pixels; where
outlines overlap, the earlier piece in PIECES wins. The jester's fire is left out of every piece: it is drawn by
InsideShow's animated fire layer (flame.webp, from scripts/inside-layers.py).

Writes asset-src/blender/inside-cut/<name>.png (colour, cropped) and <name>.npy (height 0..1, same size), plus
pieces.json (crop box, pivot, depth and flatness per piece) for the Blender script.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design-refs' / 'inside-layers' / 'side.png'
OUT = ROOT / 'asset-src' / 'blender' / 'inside-cut'

# name, side, outline (layer pixels), pivot (the point it sways or rocks about), relief (0 = flat card, 1 = full)
PIECES = [
    # ── left of the stage
    ('pins', 'L', [(0, 360), (350, 360), (350, 545), (70, 560), (70, 830), (0, 830)], (170, 450), 0.6),
    ('monkeys_l', 'L', [(0, 630), (165, 630), (275, 800), (305, 960), (485, 1040), (570, 1110), (650, 1300), (575, 1395),
                        (770, 1495), (705, 1590), (525, 1610), (505, 1810), (385, 1910), (250, 2010), (0, 2090)], (250, 2000), 1.0),
    ('troupe', 'L', [(295, 540), (820, 500), (1120, 580), (1420, 690), (1420, 1460), (900, 1520), (500, 1420), (565, 1110),
                     (485, 1040), (305, 960), (275, 800), (200, 640)], (900, 1420), 0.9),
    # ── right of the stage
    ('jester', 'R', [(2880, 560), (3270, 560), (3290, 900), (3210, 1000), (3150, 1085), (3050, 1085), (2985, 1060), (2935, 1000), (2880, 900)],
     (3060, 1070), 1.0),
    ('monkeys_r', 'R', [(3450, 800), (3640, 760), (3860, 720), (4096, 700), (4096, 1990), (3790, 1990), (3590, 1610),
                        (3420, 1500), (3440, 1300)], (3860, 1980), 1.0),
    ('cage', 'R', [(3610, 90), (4096, 90), (4096, 700), (3860, 720), (3640, 760), (3610, 760)], (3850, 760), 0.45),
    ('bear', 'R', [(2940, 30), (3490, 30), (3490, 530), (2940, 530)], (3200, 520), 0.9),
    ('wire', 'R', [(2890, 520), (3490, 330), (3690, 0), (3820, 0), (3610, 340), (3310, 570), (2950, 650)], (3300, 500), 0.25),
    ('wagon', 'R', [(2690, 960), (3420, 960), (3520, 1500), (3300, 1690), (2790, 1690), (2640, 1300)], (3050, 1690), 0.7),
    ('ferris', 'R', [(1990, 120), (2930, 120), (2930, 960), (2690, 1010), (2490, 1060), (1990, 620)], (2500, 1000), 0.0),
]
# the fire, as scripts/inside-layers.py finds it (RIGHT crop starts at x 2150), so no piece carries it
FIRE_ZONE = (2150, 0, 3050, 700)


def fire_mask(rgba: np.ndarray) -> np.ndarray:
    rgb = rgba[..., :3] / 255.0
    a = rgba[..., 3] / 255.0
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    warm = (r >= g) & (g >= b * 0.8)
    hot = (mx > 0.62) & warm & ((sat > 0.3) | (mx > 0.88)) & (a > 0.5)
    grown = cv2.GaussianBlur(cv2.dilate(hot.astype(np.uint8) * 255, np.ones((9, 9), np.uint8)), (0, 0), 3) / 255.0
    reds = warm & (r > 0.35) & (a > 0.5)
    return np.clip(np.maximum(hot * 1.0, grown * reds), 0, 1)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    im = np.array(Image.open(SRC).convert('RGBA'))
    H, W = im.shape[:2]
    alpha = im[..., 3].astype(np.float32) / 255.0
    x0, y0, x1, y1 = FIRE_ZONE
    alpha[y0:y1, x0:x1] *= 1 - fire_mask(im[y0:y1, x0:x1])
    taken = np.zeros((H, W), bool)
    meta = []
    for name, side, poly, pivot, relief in PIECES:
        m = np.zeros((H, W), np.uint8)
        cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
        own = (m > 0) & ~taken
        taken |= own
        a = alpha * own
        # the painted smoke and glow behind the figures would be sheets of geometry in 3D: keep only a trace of it
        a = np.where(a >= 0.3, a, a * 0.25)
        # the faint smoke and haze in the layer stays in the colour but does not count as body
        body = (a > 0.35).astype(np.uint8)
        body = cv2.morphologyEx(body, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        # dark paint strokes can read as thin alpha: close them and fill any hole the outside cannot reach
        body = cv2.morphologyEx(body, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(1 - body, 4)
        small = np.isin(lab, [i for i in range(1, n) if st[i][4] < 2500])
        body = body | small.astype(np.uint8)
        ys, xs = np.where(a > 0.04)
        bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        pad = 8
        bx0, by0 = max(0, bx0 - pad), max(0, by0 - pad)
        bx1, by1 = min(W, bx1 + pad), min(H, by1 + pad)
        crop = im[by0:by1, bx0:bx1].copy()
        crop[..., 3] = (a[by0:by1, bx0:bx1] * 255).astype(np.uint8)
        b = body[by0:by1, bx0:bx1]
        # depth: limbs round over at their own width, bodies keep rising towards their middle
        # the frame's edge counts as an edge too, so a figure cut by it still rounds off there
        dist = cv2.distanceTransform(np.pad(b, 1), cv2.DIST_L2, 5)[1:-1, 1:-1]
        local = np.sqrt(np.clip(dist / 26.0, 0, 1))
        big = np.sqrt(np.clip(dist / max(dist.max(), 1), 0, 1))
        h = (0.55 * local + 0.45 * big) * relief
        h = cv2.GaussianBlur(h.astype(np.float32), (0, 0), 2.5)
        Image.fromarray(crop).save(OUT / f'{name}.png')
        np.save(OUT / f'{name}.npy', h.astype(np.float16))
        np.save(OUT / f'{name}_a.npy', crop[..., 3])
        meta.append({'name': name, 'side': side, 'box': [int(bx0), int(by0), int(bx1), int(by1)], 'pivot': list(pivot), 'relief': relief,
                     'thick': float(dist.max())})
        print(f'{name:10s} box {bx0},{by0}-{bx1},{by1}  body px {int(b.sum())}  max dist {dist.max():.0f}')
    (OUT / 'pieces.json').write_text(json.dumps(meta, indent=1))


if __name__ == '__main__':
    main()
