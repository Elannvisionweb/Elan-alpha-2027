"""Cuts the four character references out of their backgrounds into design-refs/cast/cut/*.png (RGBA)."""
import cv2, numpy as np, os
os.makedirs('design-refs/cast/cut', exist_ok=True)

def on_white(name, thr=246):
    im = cv2.imread(f'design-refs/cast/{name}.jpg')
    h, w = im.shape[:2]
    light = (im.min(axis=2) >= thr).astype(np.uint8)
    n, lab = cv2.connectedComponents(light)
    edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    bg = np.isin(lab, list(edge))
    m = (~bg).astype(np.uint8) * 255
    return im, m

def grab(name, scale, fg_polys, bg_polys, rect):
    src = cv2.imread(f'design-refs/cast/{name}.jpg')
    im = cv2.resize(src, None, fx=scale, fy=scale, interpolation=cv2.INTER_LANCZOS4)
    m = np.full(im.shape[:2], cv2.GC_BGD, np.uint8)
    x0, y0, x1, y1 = [int(v * scale) for v in rect]
    m[y0:y1, x0:x1] = cv2.GC_PR_BGD
    for p in bg_polys:
        cv2.fillPoly(m, [(np.array(p) * scale).astype(np.int32)], cv2.GC_BGD)
    for p, w in fg_polys:
        cv2.polylines(m, [(np.array(p) * scale).astype(np.int32)], False, cv2.GC_FGD, int(w * scale))
    b, f = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(im, m, None, b, f, 6, cv2.GC_INIT_WITH_MASK)
    return im, ((m == 1) | (m == 3)).astype(np.uint8) * 255

def finish(name, im, m, keep=1):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    order = np.argsort(st[1:, cv2.CC_STAT_AREA])[::-1] + 1
    m = np.isin(lab, order[:keep]).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    a = cv2.GaussianBlur(m, (0, 0), 1.0)
    cv2.imwrite(f'design-refs/cast/cut/{name}.png', np.dstack([im, a]))
    print(name, im.shape, (m > 0).mean())

for n in ['ringmaster', 'jester']:
    im, m = on_white(n)
    finish(n, im, m)

# skeleton strokes through each figure seed the cut; coordinates are in the source image
clown_fg = [
    ([(330, 75), (325, 180), (290, 330), (270, 480), (230, 650), (280, 900), (300, 950)], 34),
    ([(350, 480), (360, 650), (250, 760)], 30),
    ([(180, 240), (130, 300), (130, 215), (175, 205)], 16),
    ([(400, 300), (460, 430), (490, 530)], 18),
    ([(240, 900), (230, 920)], 10),
]
im, m = grab('clown', 2.5, clown_fg, [], (40, 35, 555, 985))
finish('clown', im, m)
magician_fg = [
    ([(350, 110), (320, 240), (330, 420), (330, 620), (300, 860)], 30),
    ([(320, 400), (200, 480), (110, 540)], 22),
    ([(350, 400), (460, 470), (510, 400), (515, 340)], 14),
    ([(300, 500), (240, 760), (250, 850)], 40),
    ([(400, 620), (430, 830)], 34),
    ([(120, 800), (220, 780)], 10),
]
mag_bg = [[(30, 30), (230, 30), (120, 260), (30, 400)], [(420, 30), (570, 30), (570, 300), (470, 200)], [(30, 900), (180, 930), (560, 930), (560, 985), (30, 985)]]
im, m = grab('magician', 2.5, magician_fg, mag_bg, (30, 60, 570, 930))
finish('magician', im, m)

sheet = []
for n in ['ringmaster', 'clown', 'jester', 'magician']:
    c = cv2.imread(f'design-refs/cast/cut/{n}.png', cv2.IMREAD_UNCHANGED)
    a = c[..., 3:] / 255.
    bg = np.full(c.shape[:2] + (3,), (70, 160, 60), np.uint8)
    o = (c[..., :3] * a + bg * (1 - a)).astype(np.uint8)
    k = 800 / o.shape[0]
    sheet.append(cv2.resize(o, None, fx=k, fy=k, interpolation=cv2.INTER_AREA))
cv2.imwrite('shots/cut-sheet.png', np.hstack(sheet))
