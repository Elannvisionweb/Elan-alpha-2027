"""
Fetches the CC0 surfaces from Poly Haven and bakes the stage's ornament and the audience.
Writes to public/assets/stage/ and public/hdri/. Run once; only re-run if the art changes.
"""
import json, os, urllib.request
import cv2
import numpy as np

OUT = 'public/assets/stage'
os.makedirs(OUT, exist_ok=True)
os.makedirs('public/hdri', exist_ok=True)
UA = {'User-Agent': 'elan-site-build'}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()

def texture(asset, name, maps=('Diffuse', 'nor_gl', 'Rough'), size=1024):
    files = json.loads(get(f'https://api.polyhaven.com/files/{asset}'))
    for m in maps:
        path = f'{OUT}/{name}-{m.lower()}.webp'
        if os.path.exists(path):
            continue
        im = cv2.imdecode(np.frombuffer(get(files[m]['1k']['jpg']['url']), np.uint8), cv2.IMREAD_COLOR)
        cv2.imwrite(path, cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])
        print('got', path)

texture('velour_velvet', 'velvet')
texture('black_walnut_veneer_01', 'walnut')
texture('marble_01', 'marble')
hdr = 'public/hdri/circus_arena_1k.hdr'
if not os.path.exists(hdr):
    files = json.loads(get('https://api.polyhaven.com/files/circus_arena'))
    open(hdr, 'wb').write(get(files['hdri']['1k']['hdr']['url']))
    # graded to the show's amber: the arena's blue stage lights would turn the lacquer neon
    im = cv2.imread(hdr, cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)
    warm = im.mean(axis=2, keepdims=True) * np.array([0.42, 0.72, 1.0], np.float32)
    cv2.imwrite(hdr, (warm * 0.88 + im * 0.12 * np.array([0.5, 0.8, 1.0], np.float32)).astype(np.float32))
    print('got', hdr)

def normal_from(h, k):
    gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3)
    n = np.dstack([-gx * k, gy * k, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n[..., [2, 1, 0]] * 0.5 + 0.5) * 255).astype(np.uint8)

def spiral(img, cx, cy, r, turns, flip, value, w):
    pts = []
    for t in np.linspace(0, 1, 70):
        a = t * turns * 6.283
        rr = r * (1 - t * 0.92)
        pts.append((cx + flip * np.cos(a) * rr, cy + np.sin(a) * rr))
    cv2.polylines(img, [np.array(pts, np.int32)], False, value, w, cv2.LINE_AA)

def frieze():
    """One carved run of the stage wall: arcaded bays of gilt scrollwork on black lacquer."""
    W, H, BAYS = 4096, 512, 8
    h = np.zeros((H, W), np.float32)
    bay = W / BAYS
    # rails, dentils and bead
    h[18:34] = 0.9
    h[H - 34:H - 18] = 0.9
    for x in range(0, W, 26):
        h[42:66, x + 4:x + 18] = 0.75
        h[H - 66:H - 42, x + 4:x + 18] = 0.75
    for x in range(0, W, 13):
        cv2.circle(h, (x, 78), 4, 0.8, -1, cv2.LINE_AA)
        cv2.circle(h, (x, H - 78), 4, 0.8, -1, cv2.LINE_AA)
    for b in range(BAYS):
        cx = int(bay * (b + 0.5))
        top, bottom = 104, H - 104
        hw = int(bay * 0.44)
        # the arch
        cv2.ellipse(h, (cx, bottom), (hw, bottom - top), 0, 180, 360, 0.95, 10, cv2.LINE_AA)
        cv2.ellipse(h, (cx, bottom), (hw - 24, bottom - top - 22), 0, 180, 360, 0.6, 4, cv2.LINE_AA)
        cv2.line(h, (cx - hw, bottom), (cx + hw, bottom), 0.9, 10, cv2.LINE_AA)
        # columns between the bays
        px = int(bay * b)
        cv2.rectangle(h, (px - 13, 96), (px + 13, H - 96), 0.8, -1)
        for y in range(112, H - 112, 34):
            cv2.ellipse(h, (px, y), (10, 14), 0, 0, 360, 1.0, -1, cv2.LINE_AA)
        # scrolls
        for f in (-1, 1):
            spiral(h, cx + f * 92, bottom - 72, 62, 1.6, f, 1.0, 9)
            spiral(h, cx + f * 150, bottom - 176, 38, 1.4, -f, 0.9, 7)
            pts = np.array([(cx + f * 12, bottom - 10), (cx + f * 70, bottom - 40), (cx + f * 130, bottom - 150), (cx + f * 54, top + 92)], np.int32)
            cv2.polylines(h, [pts], False, 0.85, 8, cv2.LINE_AA)
            for t in np.linspace(0.1, 0.9, 6):
                x = cx + f * (20 + 120 * np.sin(t * 2.9))
                y = bottom - 20 - t * 170
                cv2.ellipse(h, (int(x), int(y)), (22, 9), f * (40 + t * 60), 0, 360, 0.75, -1, cv2.LINE_AA)
        # the medallion, carrying a different figure bay to bay
        r = 66
        cv2.circle(h, (cx, bottom - 128), r, 1.0, 10, cv2.LINE_AA)
        cv2.circle(h, (cx, bottom - 128), r - 18, 0.55, 3, cv2.LINE_AA)
        if b % 2 == 0:
            d = 34
            cv2.fillPoly(h, [np.array([(cx, bottom - 128 - d), (cx + d - 8, bottom - 128), (cx, bottom - 128 + d), (cx - d + 8, bottom - 128)], np.int32)], 1.0, cv2.LINE_AA)
        else:
            for k in range(8):
                a = k * 0.785
                cv2.ellipse(h, (int(cx + np.cos(a) * 24), int(bottom - 128 + np.sin(a) * 24)), (17, 7), np.degrees(a), 0, 360, 0.95, -1, cv2.LINE_AA)
    relief = cv2.GaussianBlur(h, (0, 0), 2.2)
    cavity = np.clip(cv2.GaussianBlur(h, (0, 0), 14) * 1.6, 0, 1)
    gold = np.clip((relief - 0.18) * 3.2, 0, 1)
    rng = np.random.default_rng(3)
    wear = cv2.GaussianBlur(rng.random((H, W), np.float32), (0, 0), 16)
    wear = (wear - wear.min()) / (wear.max() - wear.min())
    gilt = np.dstack([0.22 + 0.2 * wear, 0.54 + 0.12 * wear, 0.74 + 0.08 * wear])  # BGR
    lacquer = np.dstack([0.05 + 0 * wear, 0.03 + 0 * wear, 0.065 + 0.03 * wear])
    a = gold[..., None]
    shade = (1 - 0.72 * (cavity * (1 - gold)))[..., None]
    color = (gilt * a + lacquer * (1 - a)) * shade
    cv2.imwrite(f'{OUT}/frieze-color.webp', (np.clip(color, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
    cv2.imwrite(f'{OUT}/frieze-normal.webp', normal_from(relief, 4.5), [cv2.IMWRITE_WEBP_QUALITY, 84])
    # glTF order on disk as BGR: blue metal, green rough
    orm = np.dstack([gold, 0.5 - 0.22 * gold + 0.14 * wear, np.ones_like(gold)])
    cv2.imwrite(f'{OUT}/frieze-orm.webp', (np.clip(orm, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])

def crowd():
    """
    A long band of seated figures. Red = their heads, green = light catching upper edges,
    blue = a different value for every figure (the shader animates each one on its own), alpha = coverage.
    """
    W, H = 4096, 512
    rng = np.random.default_rng(11)
    sil = np.zeros((H, W), np.uint8)
    heads = np.zeros((H, W), np.uint8)
    ids = np.zeros((H, W), np.uint8)
    x = 0.0
    while x < W - 60:
        child = rng.random() < 0.12
        s = 0.72 if child else rng.uniform(0.92, 1.12)
        w = rng.uniform(104, 150) * s
        cx = int(x + w / 2)
        base = int(rng.uniform(150, 205) + (60 if child else 0))
        hr = int(rng.uniform(36, 46) * s)
        sh = int(rng.uniform(64, 90) * s)
        lean = int(rng.uniform(-18, 18))
        tilt = rng.uniform(-12, 12)
        fig = np.zeros((H, W), np.uint8)
        hd = np.zeros((H, W), np.uint8)
        hx, hy = cx + lean, base
        # coat: shoulders, sleeves resting down the sides, a collar
        body = [(cx - sh - 22, H), (cx - sh - 16, hy + 170 * s), (cx - sh - 4, hy + 108 * s), (cx - sh * 0.55, hy + 82 * s),
                (hx - 30 * s, hy + hr + 26 * s), (hx + 30 * s, hy + hr + 26 * s), (cx + sh * 0.55, hy + 82 * s),
                (cx + sh + 4, hy + 108 * s), (cx + sh + 16, hy + 170 * s), (cx + sh + 22, H)]
        cv2.fillPoly(fig, [np.array(body, np.int32)], 255, cv2.LINE_AA)
        cv2.fillPoly(fig, [np.array([(hx - 24 * s, hy + hr - 14), (hx + 24 * s, hy + hr - 14), (hx + 40 * s, hy + hr + 40 * s), (hx - 40 * s, hy + hr + 40 * s)], np.int32)], 255, cv2.LINE_AA)
        kind = rng.integers(0, 12)
        if kind == 5:  # tall stand-up collar
            cv2.fillPoly(fig, [np.array([(hx - 44 * s, hy + hr + 30), (hx - 30 * s, hy + 4), (hx - 16 * s, hy + hr + 6)], np.int32)], 255, cv2.LINE_AA)
            cv2.fillPoly(fig, [np.array([(hx + 44 * s, hy + hr + 30), (hx + 30 * s, hy + 4), (hx + 16 * s, hy + hr + 6)], np.int32)], 255, cv2.LINE_AA)
        if kind == 6:  # puffed sleeves
            for f in (-1, 1):
                cv2.ellipse(fig, (int(cx + f * (sh - 6)), int(hy + 112 * s)), (int(30 * s), int(40 * s)), 0, 0, 360, 255, -1, cv2.LINE_AA)
        cv2.ellipse(hd, (hx, hy), (int(hr - 3), int(hr + 7)), tilt, 0, 360, 255, -1, cv2.LINE_AA)
        if kind == 0:  # top hat
            cv2.rectangle(hd, (hx - hr + 2, hy - hr - 70), (hx + hr - 2, hy - hr + 8), 255, -1)
            cv2.rectangle(hd, (hx - hr - 20, hy - hr + 2), (hx + hr + 20, hy - hr + 12), 255, -1)
        elif kind == 1:  # bowler
            cv2.ellipse(hd, (hx, hy - hr + 8), (hr + 2, hr - 4), 0, 180, 360, 255, -1, cv2.LINE_AA)
            cv2.ellipse(hd, (hx, hy - hr + 10), (hr + 16, 7), 0, 0, 360, 255, -1, cv2.LINE_AA)
        elif kind == 2:  # wide hat with a plume
            cv2.ellipse(hd, (hx, hy - hr + 12), (hr + 46, 13), tilt * 0.6, 0, 360, 255, -1, cv2.LINE_AA)
            cv2.ellipse(hd, (hx, hy - hr - 6), (hr - 4, 22), 0, 180, 360, 255, -1, cv2.LINE_AA)
            cv2.ellipse(hd, (hx + 18, hy - hr - 30), (9, 44), 30, 0, 360, 255, -1, cv2.LINE_AA)
        elif kind == 3:  # hair up
            cv2.circle(hd, (hx + 6, hy - hr - 8), int(26 * s), 255, -1, cv2.LINE_AA)
        elif kind == 4:  # long hair over the shoulders
            cv2.ellipse(hd, (hx, hy + 20), (hr + 7, hr + 30), tilt, 0, 360, 255, -1, cv2.LINE_AA)
        elif kind == 7:  # bonnet
            cv2.ellipse(hd, (hx, hy - 4), (hr + 16, hr + 14), tilt, 190, 350, 255, 18, cv2.LINE_AA)
        elif kind == 8:  # cap
            cv2.ellipse(hd, (hx, hy - hr + 10), (hr + 4, hr - 10), 0, 180, 360, 255, -1, cv2.LINE_AA)
            cv2.ellipse(hd, (hx + hr, hy - hr + 14), (22, 6), 0, 0, 360, 255, -1, cv2.LINE_AA)
        fig = np.maximum(fig, hd)
        # a couple leaning in towards each other
        if rng.random() < 0.18 and len(sil):
            shift = int(rng.uniform(4, 12))
            fig = np.roll(fig, -shift, axis=1)
            hd = np.roll(hd, -shift, axis=1)
        ids[fig > 0] = int(rng.integers(8, 255))
        heads[hd > 0] = 255
        heads[(fig > 0) & (hd == 0)] = 0
        sil = np.maximum(sil, fig)
        x += w * rng.uniform(0.82, 1.02)
    a = sil.astype(np.float32) / 255
    rim = np.clip(a - cv2.GaussianBlur(np.roll(a, 14, axis=0), (0, 0), 7), 0, 1) ** 0.9
    fade = cv2.GaussianBlur(a, (0, 0), 1.6)
    bgra = np.dstack([ids, (rim * 255).astype(np.uint8), heads, (fade * 255).astype(np.uint8)])
    cv2.imwrite(f'{OUT}/crowd.png', bgra)

frieze()
crowd()
for f in sorted(os.listdir(OUT)):
    print(f, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB')
