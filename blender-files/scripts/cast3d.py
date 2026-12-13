"""
Turns a generated 3D body (Hunyuan3D-2mini, run locally: see README "Blender assets") into a performer
the site already knows how to drive.

For one performer it:
  1. imports the generated shape, turns it to face the house and fits its front silhouette onto the
     drawing (the same art the flat figure was cut from);
  2. gives it the drawing as a front projection, with the existing back texture behind;
  3. puts the existing skeleton inside it (the joints keep their place on the drawing, and get their
     depth from the body) and skins it with Blender's automatic weights;
  4. writes public/models/cast/<id>.bin + .json in the exact format src/three/show/Performer.tsx reads,
     so the poses, the cloth sway and the card-throw grip work unchanged. The old flat figure is kept
     in asset-src/blender/cast-flat/.

Run inside Blender with ID and GEN set, e.g. through MCP:
  ID = 'ringmaster'; GEN = r'...\\ringmaster.glb'; exec(open(r'...\\scripts\\blender\\cast3d.py').read())
"""
import json
import math
import os
import shutil
import struct

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PROJECT = os.path.join(os.path.dirname(bpy.data.filepath), '..', '..')
CAST_MODELS = os.path.join(PROJECT, 'public', 'models', 'cast')
FLAT = os.path.join(PROJECT, 'asset-src', 'blender', 'cast-flat')
ID = globals().get('ID')
GEN = globals().get('GEN')
YAW = globals().get('YAW', 0.0)  # extra turn (degrees about Z) if the generator faced the model elsewhere
assert ID and GEN, 'set ID and GEN before running'

JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'thL', 'knL', 'anL', 'thR', 'knR', 'anR']

# ---- the flat figure: its skeleton, and how its UVs map the drawing (u = a x + b, v = c y + d)
os.makedirs(FLAT, exist_ok=True)
for ext in ('json', 'bin'):
    keep = os.path.join(FLAT, f'{ID}.{ext}')
    if not os.path.exists(keep):
        shutil.copy(os.path.join(CAST_MODELS, f'{ID}.{ext}'), keep)
meta = json.load(open(os.path.join(FLAT, f'{ID}.json')))
raw = open(os.path.join(FLAT, f'{ID}.bin'), 'rb').read()
n0 = meta['vertices']
flat_pos = np.frombuffer(raw, np.float32, n0 * 3, 0).reshape(n0, 3)
flat_uv = np.frombuffer(raw, np.float32, n0 * 2, n0 * 12).reshape(n0, 2)
ku = np.polyfit(flat_pos[:, 0], flat_uv[:, 0], 1)
kv = np.polyfit(flat_pos[:, 1], flat_uv[:, 1], 1)
# the drawing's silhouette, as an occupancy grid in figure space (x right, y up)
GX, GY = 160, 280
x0, x1 = flat_pos[:, 0].min() - 0.15, flat_pos[:, 0].max() + 0.15
y0, y1 = -0.1, flat_pos[:, 1].max() + 0.15
art = bpy.data.images.load(os.path.join(PROJECT, 'public', 'assets', 'cast', f'{ID}-color.webp'), check_existing=False)
aw, ah = art.size
apx = np.array(art.pixels[:], np.float32).reshape(ah, aw, 4)
bpy.data.images.remove(art)
gx = x0 + (np.arange(GX) + 0.5) / GX * (x1 - x0)
gy = y0 + (np.arange(GY) + 0.5) / GY * (y1 - y0)
U = np.clip(np.polyval(ku, gx), 0, 1)
Vv = np.clip(np.polyval(kv, gy), 0, 1)
target = apx[(Vv * (ah - 1)).astype(int)][:, (U * (aw - 1)).astype(int), 3] > 0.5  # [GY, GX], row 0 = bottom

# ---- the generated body
coll = bpy.data.collections.get('Cast') or bpy.data.collections.new('Cast')
if coll.name not in bpy.context.scene.collection.children:
    bpy.context.scene.collection.children.link(coll)
bpy.context.view_layer.active_layer_collection = bpy.context.view_layer.layer_collection.children[coll.name]
for o in list(coll.objects):
    if o.name in (f'body_{ID}', f'rig_{ID}'):
        bpy.data.objects.remove(o, do_unlink=True)
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=GEN)
new = [o for o in bpy.data.objects if o not in before]
meshes = [o for o in new if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
for o in new:
    if o is not body:
        bpy.data.objects.remove(o, do_unlink=True)
body.name = body.data.name = f'body_{ID}'
body.rotation_euler[2] += math.radians(YAW)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for m in list(body.data.materials):
    body.data.materials.clear()
    break

# Blender X = figure x, Blender Z = figure y, Blender -Y = towards the house
V = np.array([v.co[:] for v in body.data.vertices], np.float64)


def score(s, dx, dy, pts, ax=1.0):
    px = pts[:, 0] * s * ax + dx
    py = (pts[:, 2] - pts[:, 2].min()) * s + dy
    ix = ((px - x0) / (x1 - x0) * GX).astype(int)
    iy = ((py - y0) / (y1 - y0) * GY).astype(int)
    ok = (ix >= 0) & (ix < GX) & (iy >= 0) & (iy < GY)
    occ = np.zeros((GY, GX), bool)
    occ[iy[ok], ix[ok]] = True
    occ = occ | np.roll(occ, 1, 0) | np.roll(occ, -1, 0) | np.roll(occ, 1, 1) | np.roll(occ, -1, 1)
    inter = (occ & target).sum()
    return inter / max(1, (occ | target).sum())


# points spread evenly over the surface (the reduced mesh has big flat triangles with few vertices)
body.data.calc_loop_triangles()
T = np.array([t.vertices[:] for t in body.data.loop_triangles], np.int64)
area = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) / 2
rng = np.random.default_rng(1)
pick = rng.choice(len(T), 160000, p=area / area.sum())
r1, r2 = rng.random((2, len(pick)))
flip = r1 + r2 > 1
r1[flip], r2[flip] = 1 - r1[flip], 1 - r2[flip]
pts = V[T[pick, 0]] + r1[:, None] * (V[T[pick, 1]] - V[T[pick, 0]]) + r2[:, None] * (V[T[pick, 2]] - V[T[pick, 0]])
h_art = flat_pos[:, 1].max() - max(0.0, flat_pos[:, 1].min())
s0 = h_art / (V[:, 2].max() - V[:, 2].min())
dx0 = (flat_pos[:, 0].min() + flat_pos[:, 0].max()) / 2 - (pts[:, 0].min() + pts[:, 0].max()) / 2 * s0
best = (score(s0, dx0, max(0.0, flat_pos[:, 1].min()), pts), s0, dx0, max(0.0, flat_pos[:, 1].min()), 1.0)
# coordinate descent on scale, offset and a width-only stretch, coarse to fine
for step in (0.04, 0.02, 0.01, 0.005, 0.0025):
    improved = True
    while improved:
        improved = False
        _, s, dx, dy, ax = best
        for c in ((s * (1 + step), dx, dy, ax), (s * (1 - step), dx, dy, ax), (s, dx + step, dy, ax), (s, dx - step, dy, ax),
                  (s, dx, dy + step, ax), (s, dx, dy - step, ax), (s, dx, dy, ax * (1 + step)), (s, dx, dy, ax * (1 - step))):
            if abs(c[3] - 1) > 0.07:  # a little stretch only: more would distort the body
                continue
            sc_ = score(c[0], c[1], c[2], pts, c[3])
            if sc_ > best[0] + 1e-5:
                best = (sc_, *c)
                improved = True
iou, s, dx, dy, ax = best
zmin = V[:, 2].min()
for v in body.data.vertices:
    co = v.co
    v.co = Vector((co.x * s * ax + dx, co.y * s, (co.z - zmin) * s + dy))
body.data.update()
V = np.array([v.co[:] for v in body.data.vertices], np.float64)
# centre the body's depth on its own middle
ymid = (np.percentile(V[:, 1], 2) + np.percentile(V[:, 1], 98)) / 2
for v in body.data.vertices:
    v.co.y -= ymid
body.data.update()
print(f'{ID}: silhouette fit IoU {iou:.3f} (scale {s:.3f}, width x{ax:.3f}, dx {dx:.3f}, dy {dy:.3f})')

# ---- joints: where the drawing put them, at the body's depth
bm_tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())


def depth_at(x, z):
    a = bm_tree.ray_cast(Vector((x, -50, z)), Vector((0, 1, 0)))
    b = bm_tree.ray_cast(Vector((x, 50, z)), Vector((0, -1, 0)))
    if a[0] and b[0]:
        return (a[0].y + b[0].y) / 2
    near = bm_tree.find_nearest(Vector((x, 0, z)))
    return near[0].y if near[0] else 0.0


bone_meta = {b['name']: b for b in meta['bones']}
J = {}
for name in JOINTS:
    x, y, _ = bone_meta[name]['pos']
    J[name] = Vector((x, depth_at(x, y), y))
tips = {k: Vector((p[0], J['wrL' if k == 'L' else 'wrR'].y, p[1])) for k, p in meta['tip'].items()}

# ---- the skeleton
for o in list(coll.objects):
    if o.name == f'rig_{ID}':
        bpy.data.objects.remove(o, do_unlink=True)
arm = bpy.data.armatures.new(f'rig_{ID}')
rig = bpy.data.objects.new(f'rig_{ID}', arm)
coll.objects.link(rig)
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
CHILD = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head', 'shL': 'elL', 'elL': 'wrL', 'shR': 'elR', 'elR': 'wrR',
         'thL': 'knL', 'knL': 'anL', 'thR': 'knR', 'knR': 'anR'}
eb = {}
for name in JOINTS:
    b = arm.edit_bones.new(name)
    b.head = J[name]
    if name in CHILD:
        b.tail = J[CHILD[name]]
    elif name == 'head':
        b.tail = J['head'] + Vector((0, 0, 0.32))
    elif name in ('wrL', 'wrR'):
        b.tail = tips['L' if name == 'wrL' else 'R']
    else:  # ankles: down and forward to the toe
        b.tail = J[name] + Vector((0, -0.14, -0.36))
    if (b.tail - b.head).length < 0.02:
        b.tail = b.head + Vector((0, 0, 0.05))
    eb[name] = b
for name in JOINTS:
    p = bone_meta[name]['parent']
    if p:
        eb[name].parent = eb[p]
bpy.ops.object.mode_set(mode='OBJECT')

# ---- skin: Blender's bone-heat weights, with a nearest-bone fallback for anything it misses
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
me = body.data
groups = {g.index: g.name for g in body.vertex_groups}
n = len(me.vertices)
W = np.zeros((n, len(JOINTS)), np.float32)
for v in me.vertices:
    for g in v.groups:
        name = groups.get(g.group)
        if name in JOINTS:
            W[v.index, JOINTS.index(name)] = g.weight
segs = []
for name in JOINTS:
    child = CHILD.get(name)
    a = np.array(J[name][:])
    b = np.array((J[child] if child else (J[name] + Vector((0, 0, 0.2)) if name == 'head' else J[name]))[:])
    segs.append((a, b))
P = np.array([v.co[:] for v in me.vertices], np.float64)
missing = W.sum(1) < 1e-4
if missing.any():
    D = np.zeros((missing.sum(), len(JOINTS)))
    for j, (a, b) in enumerate(segs):
        ab = b - a
        t = np.clip(((P[missing] - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
        D[:, j] = np.linalg.norm(P[missing] - (a + t[:, None] * ab), axis=1)
    near = np.argsort(D, 1)[:, :2]
    rows = np.arange(len(near))
    w0 = 1 / np.maximum(D[rows, near[:, 0]], 1e-3) ** 2
    w1 = 1 / np.maximum(D[rows, near[:, 1]], 1e-3) ** 2
    Wm = np.zeros((len(near), len(JOINTS)), np.float32)
    Wm[rows, near[:, 0]] = w0 / (w0 + w1)
    Wm[rows, near[:, 1]] = w1 / (w0 + w1)
    W[missing] = Wm
print(f'{ID}: {missing.sum()} of {n} vertices had no heat weights')
order = np.argsort(-W, 1)[:, :4]
top = np.take_along_axis(W, order, 1)
top = top / np.maximum(top.sum(1, keepdims=True), 1e-9)
w8 = np.floor(top * 255 + 0.5).astype(np.int32)
w8[:, 0] += 255 - w8.sum(1)
w8 = np.clip(w8, 0, 255).astype(np.uint8)
j8 = order.astype(np.uint8)

# ---- cloth that swings: below the hips and away from the legs (coat tails, skirts, sleeves' cuffs)
hipz = J['hips'].z
leg = [segs[JOINTS.index(k)] for k in ('thL', 'knL', 'thR', 'knR')]
dleg = np.full(n, 9.0)
for a, b in leg:
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    dleg = np.minimum(dleg, np.linalg.norm(P - (a + t[:, None] * ab), axis=1))
sway = np.clip((hipz - P[:, 2]) / 0.9, 0, 1) * np.clip((dleg - 0.12) / 0.25, 0, 1)
sway8 = np.floor(sway * 255 + 0.5).astype(np.uint8)

# ---- geometry out, in three.js space (x, y up, z towards the house) with the drawing projected on
pos3 = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype(np.float32)
uv = np.stack([np.polyval(ku, pos3[:, 0]), np.polyval(kv, pos3[:, 1])], 1).astype(np.float32)
# a preview in Blender only: the drawing on the body, through the same projection
art_uv = me.uv_layers.get('art') or me.uv_layers.new(name='art')
loop_v = np.zeros(len(me.loops), np.int64)
me.loops.foreach_get('vertex_index', loop_v)
art_uv.data.foreach_set('uv', uv[loop_v].ravel())
pmat = bpy.data.materials.get(f'preview_{ID}') or bpy.data.materials.new(f'preview_{ID}')
pmat.use_nodes = True
bsdf = next(x for x in pmat.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
tex = next((x for x in pmat.node_tree.nodes if x.type == 'TEX_IMAGE'), None) or pmat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = bpy.data.images.load(os.path.join(PROJECT, 'public', 'assets', 'cast', f'{ID}-color-solid.webp'), check_existing=True)
pmat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
me.materials.clear()
me.materials.append(pmat)

me.calc_loop_triangles()
tris = np.array([t.vertices[:] for t in me.loop_triangles], np.int64)
fn = np.array([t.normal[:] for t in me.loop_triangles], np.float64)
front = tris[fn[:, 1] < 0]  # facing the house (-Y in Blender)
back = tris[fn[:, 1] >= 0]
assert n < 65536, f'{n} vertices do not fit 16-bit indices: reduce the face count'
index = np.concatenate([front.ravel(), back.ravel()]).astype(np.uint16)
blob = pos3.tobytes() + uv.tobytes() + w8.tobytes() + j8.tobytes() + sway8.tobytes()
if len(blob) % 2:
    blob += b'\0'
blob += index.tobytes()
open(os.path.join(CAST_MODELS, f'{ID}.bin'), 'wb').write(blob)
out_meta = dict(meta)
out_meta.update(
    vertices=n,
    front=int(front.size),
    back=int(back.size),
    solid=True,
    bones=[{'name': k, 'parent': bone_meta[k]['parent'], 'pos': [J[k].x, J[k].z, -J[k].y]} for k in JOINTS],
    tip={k: [p.x, p.z, -p.y] for k, p in tips.items()},
)
json.dump(out_meta, open(os.path.join(CAST_MODELS, f'{ID}.json'), 'w'))
print(f'{ID}: wrote {n} vertices, {len(tris)} triangles ({len(front)} front), {len(blob)} bytes')
