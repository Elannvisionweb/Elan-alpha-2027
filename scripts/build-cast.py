"""
Turns each character cut-out (scripts/cast-cutout.py) into a skinned 3D figure:
the silhouette is inflated into a closed volume, a skeleton is placed on the art, and skin weights
are computed from distance measured *inside* the figure, so an arm never drags the coat beside it.

Writes public/models/cast/<id>.bin + .json and public/assets/cast/<id>-{color,normal,back}.webp.
Joint positions live in JOINTS below, in pixels of shots/cut-sheet.png (as displayed at 2000px wide).
"""
import json, os, struct, sys
import cv2
import numpy as np
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

OUT_H = 1536
STEP = 9
WORLD_H = 2.95

# sheet layout: panel widths at 800px tall, then displayed at 2000/2205
PANELS = {'ringmaster': (0, 800 / 2000), 'clown': (565, 800 / 2540), 'jester': (565 + 464, 800 / 1600), 'magician': (565 + 464 + 701, 800 / 2540)}
SHEET = 2000 / 2205

BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'thL', 'knL', 'anL', 'thR', 'knR', 'anR']
PARENT = {'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck', 'shL': 'chest', 'elL': 'shL', 'wrL': 'elL', 'shR': 'chest', 'elR': 'shR', 'wrR': 'elR', 'thL': 'hips', 'knL': 'thL', 'anL': 'knL', 'thR': 'hips', 'knR': 'thR', 'anR': 'knR'}
# L = the figure's left, which is on the viewer's right
JOINTS = {
    'ringmaster': dict(hips=(243, 345), spine=(247, 290), chest=(250, 225), neck=(258, 172), head=(250, 130), top=(250, 75),
                       shL=(320, 212), elL=(352, 305), wrL=(397, 250), tipL=(385, 180), shR=(186, 215), elR=(150, 292), wrR=(92, 345), tipR=(80, 385),
                       thL=(278, 350), knL=(310, 500), anL=(303, 600), toeL=(310, 700), thR=(215, 350), knR=(232, 510), anR=(258, 590), toeR=(215, 680)),
    'clown': dict(hips=(705, 345), spine=(708, 290), chest=(718, 240), neck=(735, 182), head=(740, 135), top=(760, 50),
                  shL=(792, 205), elL=(845, 325), wrL=(857, 375), tipL=(845, 420), shR=(650, 190), elR=(578, 202), wrR=(622, 150), tipR=(660, 152),
                  thL=(745, 375), knL=(748, 500), anL=(725, 610), toeL=(725, 680), thR=(668, 375), knR=(650, 490), anR=(680, 610), toeR=(675, 660)),
    'jester': dict(hips=(1250, 385), spine=(1250, 345), chest=(1250, 300), neck=(1250, 250), head=(1248, 195), top=(1240, 95),
                   shL=(1308, 285), elL=(1378, 342), wrL=(1402, 245), tipL=(1400, 205), shR=(1182, 290), elR=(1130, 398), wrR=(1085, 318), tipR=(1040, 300),
                   thL=(1292, 395), knL=(1392, 468), anL=(1305, 558), toeL=(1320, 620), thR=(1232, 400), knR=(1226, 550), anR=(1232, 652), toeR=(1205, 710)),
    'magician': dict(hips=(1782, 430), spine=(1782, 370), chest=(1778, 300), neck=(1790, 236), head=(1788, 185), top=(1800, 75),
                     shL=(1852, 300), elL=(1925, 358), wrL=(1945, 292), tipL=(1937, 215), shR=(1722, 292), elR=(1702, 345), wrR=(1672, 372), tipR=(1615, 390),
                     thL=(1825, 440), knL=(1860, 550), anL=(1862, 645), toeL=(1860, 660), thR=(1760, 440), knR=(1745, 555), anR=(1728, 645), toeR=(1715, 660)),
}
HOLES = {'ringmaster': [(0.81, 0.21), (0.8, 0.25), (0.82, 0.18)]}
ENDS = dict(head='top', wrL='tipL', wrR='tipR', anL='toeL', anR='toeR')
# what the back of the head and body are made of: (head fill BGR, darkening of the blurred costume)
BACKS = {'ringmaster': ((28, 26, 60), 0.62), 'clown': ((205, 215, 225), 0.7), 'jester': ((62, 28, 50), 0.7), 'magician': ((24, 18, 14), 0.6)}

def to_src(id, p):
    off, k = PANELS[id]
    return np.array([(p[0] / SHEET - off) / k, p[1] / SHEET / k], float)

def seg_dist(px, a, b):
    ab = b - a
    t = np.clip(((px - a) @ ab) / max(ab @ ab, 1e-6), 0, 1)
    return np.linalg.norm(px - (a + t[:, None] * ab), axis=1)

def build(id):
    rgba = cv2.imread(f'design-refs/cast/cut/{id}.png', cv2.IMREAD_UNCHANGED)
    if id == 'ringmaster':
        # the pockets of paper enclosed by the coat, arm and cane
        white = (rgba[..., :3].min(axis=2) >= 225).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(white)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > 800 and st[i, cv2.CC_STAT_TOP] > 260:
                rgba[..., 3][cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5))) > 0] = 0
    if id == 'clown':
        rgba[int(rgba.shape[0] * 0.945):, :, 3] = 0   # floor shadow below the boots
    if id == 'magician':
        rgba[int(rgba.shape[0] * 0.915):, :, 3] = 0
    a = rgba[..., 3] > 127
    n, lab, st, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8))
    a = lab == (1 + np.argmax(st[1:, cv2.CC_STAT_AREA]))
    ys, xs = np.where(a)
    x0, x1, y0, y1 = xs.min() - 14, xs.max() + 15, ys.min() - 14, ys.max() + 15
    x0, y0 = max(x0, 0), max(y0, 0)
    crop = rgba[y0:y1, x0:x1].copy()
    crop[..., 3][~a[y0:y1, x0:x1]] = 0
    k = OUT_H / crop.shape[0]
    crop = cv2.resize(crop, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC if k > 1 else cv2.INTER_AREA)
    H, W = crop.shape[:2]
    if id in ('clown', 'magician'):
        blur = cv2.GaussianBlur(crop[..., :3], (0, 0), 1.6)
        crop[..., :3] = np.clip(crop[..., :3] * 1.55 - blur * 0.55, 0, 255).astype(np.uint8)
    joints = {j: (to_src(id, p) - (x0, y0)) * k for j, p in JOINTS[id].items()}

    # paper trapped inside the drawing (fractions of the cropped figure): flood each pocket out
    for fx, fy in HOLES.get(id, []):
        seed = (int(fx * W), int(fy * H))
        paper = (crop[..., :3].min(axis=2) >= 200).astype(np.uint8)
        if paper[seed[1], seed[0]]:
            n, lab = cv2.connectedComponents(paper)
            crop[..., 3][cv2.dilate((lab == lab[seed[1], seed[0]]).astype(np.uint8), np.ones((5, 5))) > 0] = 0
    mask = crop[..., 3] > 127
    d = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5).astype(np.float32)
    # inflate: each point takes a circular cross-section from the local half-width of the shape
    local = cv2.GaussianBlur(ndi.maximum_filter(d, size=91), (0, 0), 22)
    z = np.sqrt(np.clip(2 * local * d - d * d, 0, None)) * 0.82
    z = np.minimum(z, 118 + 0.25 * np.maximum(z - 118, 0))
    z = cv2.GaussianBlur(z, (0, 0), 5) * mask
    z = np.where(mask, np.maximum(z, 2.5), 0)

    # the head is made rounder than the flat art suggests: it turns, and has to read as a skull
    hc = joints['head']
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.linalg.norm(joints['head'] - joints['neck']) * 1.15
    dome = np.sqrt(np.clip(1 - ((xx - hc[0]) ** 2 + (yy - hc[1]) ** 2) / (r * r), 0, 1)) * r * 0.9
    z = np.maximum(z, dome * mask)

    # grid over the shape, one cell wider than it: the alpha test cuts the true silhouette
    gh, gw = H // STEP + 2, W // STEP + 2
    gy, gx = np.mgrid[0:gh, 0:gw]
    px = np.stack([gx.ravel() * STEP, gy.ravel() * STEP], 1).astype(np.float32)
    grown = cv2.dilate(mask.astype(np.uint8), np.ones((STEP * 2 + 3, STEP * 2 + 3)))
    ix = np.clip(px.astype(int), 0, [W - 1, H - 1])
    keep = grown[ix[:, 1], ix[:, 0]] > 0
    idx = -np.ones(gh * gw, int)
    idx[keep] = np.arange(keep.sum())
    pts = px[keep]
    zs = z[ix[keep, 1], ix[keep, 0]]
    N = len(pts)

    quads = []
    for y in range(gh - 1):
        for x in range(gw - 1):
            a0, b0, c0, d0 = idx[y * gw + x], idx[y * gw + x + 1], idx[(y + 1) * gw + x], idx[(y + 1) * gw + x + 1]
            if min(a0, b0, c0, d0) >= 0:
                quads += [(a0, c0, b0), (b0, c0, d0)]
    front = np.array(quads, np.uint32)

    # distance measured inside the shape
    rows, cols, vals = [], [], []
    for dx, dy, w in [(1, 0, 1), (0, 1, 1), (1, 1, 1.41), (1, -1, 1.41)]:
        for y in range(gh):
            for x in range(gw):
                nx, ny = x + dx, y + dy
                if 0 <= nx < gw and 0 <= ny < gh:
                    i, j = idx[y * gw + x], idx[ny * gw + nx]
                    if i >= 0 and j >= 0:
                        rows.append(i); cols.append(j); vals.append(w * STEP)
    graph = coo_matrix((vals, (rows, cols)), shape=(N, N)).tocsr()

    dist = np.zeros((N, len(BONES)), np.float32)
    for b, name in enumerate(BONES):
        if name == 'hips':
            seed = seg_dist(pts, joints['hips'], (joints['thL'] + joints['thR']) / 2)
            end = joints['hips']
        else:
            end = joints[ENDS[name]] if name in ENDS else joints[[c for c, p in PARENT.items() if p == name][0]]
            seed = seg_dist(pts, joints[name], end)
        start = np.argsort(seed)[:max(3, int((seed < STEP * 1.5).sum()))]
        g = dijkstra(graph, directed=False, indices=start, min_only=True)
        g[~np.isfinite(g)] = 1e5
        dist[:, b] = g + seed * 0.15
    w = 1 / np.power(dist + 10, 5)
    order = np.argsort(-w, axis=1)[:, :4]
    top = np.take_along_axis(w, order, 1)
    top /= top.sum(1, keepdims=True)

    # how freely each point hangs: nothing at the waist, most at hems, tails and loose edges
    hip_y = joints['hips'][1]
    edge = 1 - np.clip(d[ix[keep, 1], ix[keep, 0]] / 60, 0, 1)
    sway = np.clip((pts[:, 1] - hip_y) / (H - hip_y), 0, 1) ** 1.3 * (0.5 + 0.5 * edge)

    # world space: feet on the floor, the figure centred on its hips
    foot = max(joints['toeL'][1], joints['toeR'][1], joints['anL'][1], joints['anR'][1])
    foot = min(H, foot + 20)
    scale = WORLD_H / H
    def world(p, zv=0):
        return np.array([(p[0] - joints['hips'][0]) * scale, (foot - p[1]) * scale, zv * scale], np.float32)
    posF = np.stack([(pts[:, 0] - joints['hips'][0]) * scale, (foot - pts[:, 1]) * scale, zs * scale], 1).astype(np.float32)
    posB = posF * (1, 1, -1)
    pos = np.vstack([posF, posB]).astype(np.float32)
    uv = np.stack([pts[:, 0] / W, 1 - pts[:, 1] / H], 1).astype(np.float32)
    uvs = np.vstack([uv, uv])
    si = np.vstack([order, order]).astype(np.uint8)
    # weights must still sum to exactly 255 once they are bytes
    sw = np.round(np.vstack([top, top]) * 255).astype(np.int32)
    sw[:, 0] += 255 - sw.sum(1)
    sw = sw.astype(np.uint8)
    sways = (np.r_[sway, sway] * 255).astype(np.uint8)
    back = (front[:, [0, 2, 1]] + N).astype(np.uint16)
    front = front.astype(np.uint16)

    head = b''.join(a.tobytes() for a in [pos, uvs, sw, si, sways])
    head += bytes(len(head) % 2)
    bin = head + front.tobytes() + back.tobytes()
    meta = {
        'vertices': len(pos), 'front': len(front) * 3, 'back': len(back) * 3,
        'aspect': W / H, 'height': WORLD_H,
        'bones': [{'name': n, 'parent': PARENT.get(n), 'pos': world(joints[n]).tolist()} for n in BONES],
        'tip': {'L': world(joints['tipL']).tolist(), 'R': world(joints['tipR']).tolist()},
    }
    os.makedirs('public/models/cast', exist_ok=True)
    os.makedirs('public/assets/cast', exist_ok=True)
    open(f'public/models/cast/{id}.bin', 'wb').write(bin)
    json.dump(meta, open(f'public/models/cast/{id}.json', 'w'))

    # bleed colour past the silhouette so filtering never shows the old background
    color = crop.copy()
    solid = crop[..., 3] > 200
    near = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    color[..., :3] = crop[near[0], near[1]][..., :3]
    color[..., 3] = cv2.GaussianBlur(crop[..., 3], (0, 0), 0.7)
    cv2.imwrite(f'public/assets/cast/{id}-color.webp', color, [cv2.IMWRITE_WEBP_QUALITY, 90])

    # fine folds: the art's own light and dark, as a relief
    L = cv2.cvtColor(color[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    fine = cv2.GaussianBlur(L, (0, 0), 1.2) - cv2.GaussianBlur(L, (0, 0), 22)
    gx_ = cv2.Sobel(fine, cv2.CV_32F, 1, 0, ksize=3)
    gy_ = cv2.Sobel(fine, cv2.CV_32F, 0, 1, ksize=3)
    nrm = np.dstack([-gx_ * 2.4, gy_ * 2.4, np.ones_like(L)])
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    # BGR on disk: blue z, green y, red x
    tex = ((nrm[..., [2, 1, 0]] * 0.5 + 0.5) * 255).astype(np.uint8)
    cv2.imwrite(f'public/assets/cast/{id}-normal.webp', tex, [cv2.IMWRITE_WEBP_QUALITY, 82])

    # the back: the costume's colours without its features, and no face
    fill, dark = BACKS[id]
    small = cv2.resize(color[..., :3], (W // 3, H // 3), interpolation=cv2.INTER_AREA)
    b = cv2.medianBlur(small, 21)
    b = (b * dark).astype(np.uint8)
    hc3 = tuple(int(v / 3) for v in joints['head'])
    head_h = int(np.linalg.norm(joints['head'] - joints['chest']) / 3)
    yy3, xx3 = np.mgrid[0:b.shape[0], 0:b.shape[1]]
    m = np.clip(1.2 - ((xx3 - hc3[0]) ** 2 + (yy3 - hc3[1]) ** 2) / (head_h * 0.72) ** 2, 0, 1)[..., None]
    b = (b * (1 - m) + np.array(fill) * m).astype(np.uint8)
    cv2.imwrite(f'public/assets/cast/{id}-back.webp', b, [cv2.IMWRITE_WEBP_QUALITY, 80])

    # proof: skeleton over the art, and shaded depth
    proof = np.dstack([color[..., :3]]) .copy()
    proof[crop[..., 3] < 128] = (70, 160, 60)
    for n in BONES:
        p = joints[n].astype(int)
        cv2.circle(proof, tuple(p), 9, (0, 255, 255), -1)
        if n in PARENT:
            cv2.line(proof, tuple(joints[PARENT[n]].astype(int)), tuple(p), (0, 255, 255), 3)
    shade = np.clip(cv2.Laplacian(z, cv2.CV_32F, ksize=5) * -0.02 + z / z.max() * 0.9, 0, 1)
    shade = cv2.cvtColor((shade * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR)
    p = np.hstack([proof, shade])
    print(id, 'verts', len(pos), 'tris', (len(front) + len(back)), 'size', W, H, 'bin KB', len(bin) // 1024)
    return cv2.resize(p, None, fx=720 / H, fy=720 / H, interpolation=cv2.INTER_AREA)

ids = sys.argv[1:] or ['ringmaster', 'clown', 'jester', 'magician']
sheet = [build(i) for i in ids]
cv2.imwrite('shots/cast-proof.png', np.hstack(sheet))
