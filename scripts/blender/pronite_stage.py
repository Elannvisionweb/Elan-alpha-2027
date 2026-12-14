"""
The pro-nite concert stage: deck, box truss, LED-wall frame, flown line arrays, moving heads, DJ booth,
backline, flame projectors, CO2 cannons, firework racks on the roof, barrier, rubber pad.

Run headless:
  "D:/New folder/blender.exe" -b --factory-startup -P scripts/blender/pronite_stage.py -- asset-src/blender/pronite_raw.glb
then
  node scripts/blender/pack-glb.mjs asset-src/blender/pronite_raw.glb public/models/pronite-stage.glb

Everything is modelled in THREE.JS axes (x right, y up, z toward the crowd) and mapped to Blender's Z-up on the way
in (b = (x, -z, y)), so the glTF exporter's Y-up conversion hands the same numbers back. Origin = middle of the deck's
front-to-back span on the ground; the stage faces +z. Dimensions match src/three/show/Pronite.tsx.

The code reads these names from the file:
  head_0..9        moving-head bodies, origin at their pivot (lens faces local -y, like the beam cones)
  flame_N          nozzle mouths of the flame projectors
  co2_N            mouths of the CO2 cannons
  launcher_N       mouths of the firework mortar tubes
  materials        deck_black deck_top steel alu speaker grille drape flame_red brass rubber tape concrete roof
                   glow (show-coloured LEDs) lens (head lenses)
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

random.seed(1927)
OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.join(os.getcwd(), 'pronite_raw.glb')

W = 30.0
DECK_H = 3.4
TRUSS_H = 23.0
ARCH = 5.0
TOP = DECK_H + TRUSS_H
SW, SH = 20.0, 11.25
SY = DECK_H + 8.8 + SH / 2

Tm = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
Ti = Tm.inverted()


def Tv(v):
    return Tm @ Vector(v)


# ───────────── scene ─────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = bpy.data.collections.new('Pronite')
sc.collection.children.link(col)

MATS = {}


def material(name, color, metal=0.0, rough=0.5, emit=None, strength=3.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    MATS[name] = m


material('deck_black', (0.045, 0.04, 0.055), 0.1, 0.7)
material('deck_top', (0.09, 0.085, 0.1), 0.35, 0.38)
material('steel', (0.11, 0.115, 0.13), 0.85, 0.5)
material('alu', (0.62, 0.65, 0.7), 0.95, 0.32)
material('speaker', (0.03, 0.03, 0.036), 0.1, 0.85)
material('grille', (0.07, 0.07, 0.08), 0.7, 0.55)
material('drape', (0.012, 0.01, 0.016), 0.0, 1.0)
material('flame_red', (0.5, 0.05, 0.03), 0.6, 0.42)
material('brass', (0.72, 0.5, 0.2), 1.0, 0.3)
material('rubber', (0.025, 0.025, 0.03), 0.0, 0.92)
material('tape', (0.75, 0.75, 0.72), 0.0, 0.8)
material('concrete', (0.2, 0.2, 0.21), 0.0, 0.95)
material('roof', (0.02, 0.02, 0.025), 0.2, 0.7)
material('glow', (0.9, 0.9, 0.9), 0.0, 0.4, emit=(1, 1, 1), strength=3)
material('lens', (1, 0.97, 0.9), 0.0, 0.2, emit=(1, 0.95, 0.85), strength=6)

BM = {}


def bm_of(name):
    if name not in BM:
        BM[name] = bmesh.new()
    return BM[name]


# ───────────── primitives (three.js coordinates in, Blender out) ─────────────
def box(m, c, s, R=None):
    """Axis box centred on c with size s=(x, y, z); R is an optional 3x3 rotation in three.js space."""
    Rb = (Tm @ (R if R is not None else Matrix.Identity(3)) @ Ti).to_4x4()
    M = Matrix.Translation(Tv(c)) @ Rb @ Matrix.Diagonal((s[0], s[2], s[1], 1.0))
    bmesh.ops.create_cube(bm_of(m), size=1.0, matrix=M)


def cyl(m, a, b, r0, r1=None, seg=8, caps=True, smooth=False):
    A, B = Tv(a), Tv(b)
    d = B - A
    L = d.length
    if L < 1e-6:
        return
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
    M = Matrix.Translation((A + B) / 2) @ rot
    bm = bm_of(m)
    r = bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r0, radius2=r0 if r1 is None else r1, depth=L, matrix=M)
    if smooth:
        axis = d.normalized()
        for v in r['verts']:
            for f in v.link_faces:
                if abs(f.normal.dot(axis)) < 0.5:
                    f.smooth = True


def ball(m, c, r, seg=8):
    bmesh.ops.create_uvsphere(bm_of(m), u_segments=seg, v_segments=max(4, seg // 2), radius=r, matrix=Matrix.Translation(Tv(c)))


def hull(m, pts):
    bm = bm_of(m)
    vs = [bm.verts.new(Tv(p)) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)


def basis(u):
    """(p, u, q) orthonormal frame in three.js space for a truss running along u."""
    u = Vector(u).normalized()
    ref = Vector((0, 1, 0)) if abs(u.y) < 0.9 else Vector((1, 0, 0))
    p = u.cross(ref).normalized()
    q = u.cross(p).normalized()
    return p, u, q


def truss(a, b, w=0.7, step=None, rc=0.05, rl=0.026, plates=3.0, chord='alu', lace='alu'):
    a, b = Vector(a), Vector(b)
    p, u, q = basis(b - a)
    L = (b - a).length
    h = w / 2
    corners = [(p + q) * h, (-p + q) * h, (-p - q) * h, (p - q) * h]
    n = max(1, int(round(L / (step or w))))
    st = L / n
    for c in corners:
        cyl(chord, a + c, b + c, rc, seg=6)
    for i in range(n):
        p0, p1 = a + u * (st * i), a + u * (st * (i + 1))
        for k in range(4):
            c0, c1 = corners[k], corners[(k + 1) % 4]
            if (i + k) % 2 == 0:
                cyl(lace, p0 + c0, p1 + c1, rl, seg=4, caps=False)
            else:
                cyl(lace, p0 + c1, p1 + c0, rl, seg=4, caps=False)
    R = Matrix((p, u, q)).transposed()
    if plates:
        k = 0.0
        while k <= L + 0.01:
            box('steel', a + u * k, (w + 0.14, 0.05, w + 0.14), R)
            k += plates
        if abs(L - (k - plates)) > 0.3:
            box('steel', b, (w + 0.14, 0.05, w + 0.14), R)


def rot(axis, ang):
    return Matrix.Rotation(ang, 3, axis)


def empty(name, p):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = 'PLAIN_AXES'
    e.empty_display_size = 0.2
    e.location = Tv(p)
    col.objects.link(e)


# ═════════════ ground pad ═════════════
box('concrete', (0, 0.04, 3), (49.0, 0.08, 23.0))
box('rubber', (0, 0.1, 3), (48.0, 0.04, 22.0))

# ═════════════ deck ═════════════
box('deck_black', (0, 1.6, 0), (29.8, 3.2, 11.8))
box('deck_top', (0, 3.3, 0), (30.0, 0.2, 12.0))
box('alu', (0, DECK_H - 0.02, 6.03), (30.1, 0.07, 0.07))
box('alu', (0, DECK_H - 0.02, -6.03), (30.1, 0.07, 0.07))
for s in (-1, 1):
    box('alu', (s * 15.03, DECK_H - 0.02, 0), (0.07, 0.07, 12.1))
# the pleated skirt along the front
for i in range(75):
    x = -14.8 + i * 0.4
    box('drape', (x, 1.55, 6.04 + (0.08 if i % 2 else 0.0)), (0.22, 3.0, 0.07))
# wings
for s in (-1, 1):
    box('deck_black', (s * 18, 1.28, -1), (6.0, 2.56, 9.0))
    box('deck_top', (s * 18, 2.65, -1), (6.1, 0.14, 9.1))
    # rails on the front and outer edges
    for z in (3.3,):
        for i in range(5):
            box('steel', (s * (15.4 + i * 1.5), 3.25, z), (0.06, 1.1, 0.06))
        cyl('steel', (s * 15.4, 3.75, z), (s * 21.4, 3.75, z), 0.03, seg=6)
        cyl('steel', (s * 15.4, 3.3, z), (s * 21.4, 3.3, z), 0.03, seg=6)
    for i in range(5):
        z = -5.3 + i * 2.0
        box('steel', (s * 20.9, 3.25, z), (0.06, 1.1, 0.06))
    cyl('steel', (s * 20.9, 3.75, -5.3), (s * 20.9, 3.75, 3.3), 0.03, seg=6)
    cyl('steel', (s * 20.9, 3.3, -5.3), (s * 20.9, 3.3, 3.3), 0.03, seg=6)
# stairs
for s in (-1, 1):
    x = s * 8.75
    for k, (h, z0) in enumerate([(2.55, 6.4), (1.7, 7.2), (0.85, 8.0)]):
        box('deck_top', (x, h / 2, z0), (2.0, h, 0.8))
        box('alu', (x, h + 0.01, z0 + 0.38), (2.0, 0.04, 0.05))
    for sx in (-1.05, 1.05):
        cyl('steel', (x + sx, 1.1, 8.4), (x + sx, 3.9, 6.0), 0.03, seg=6)
        box('steel', (x + sx, 0.5, 8.4), (0.05, 1.0, 0.05))
        box('steel', (x + sx, 3.45, 6.0), (0.05, 0.9, 0.05))
# gaffer tape marks on the floor
box('tape', (0, 3.41, 0), (0.07, 0.02, 11.4))
box('tape', (0, 3.41, 4.0), (26.0, 0.02, 0.06))
for x in (-12, -6, 6, 12):
    box('tape', (x, 3.41, 2.0), (0.5, 0.02, 0.07))
    box('tape', (x, 3.41, 2.0), (0.07, 0.02, 0.5))

# ═════════════ truss: towers, spans, roof grid ═════════════
TX = W / 2 - 1
ZF, ZB = 1.0, -4.5
for x in (-TX, TX):
    for z in (ZF, ZB):
        truss((x, DECK_H, z), (x, TOP, z), 0.7, plates=3.0)
        box('steel', (x, DECK_H + 0.04, z), (1.2, 0.08, 1.2))
        box('steel', (x, TOP, z), (1.0, 0.7, 1.0))  # the corner block
for z in (ZF, ZB):
    truss((-TX - 0.5, TOP, z), (TX + 0.5, TOP, z), 0.7, plates=3.0)
for x in (-TX, -7.0, 0.0, 7.0, TX):
    truss((x, TOP, ZF), (x, TOP, ZB), 0.45, rc=0.04, rl=0.02, plates=2.75)
# rear stays: the wall's supports
for x in (-9.0, 9.0):
    truss((x, DECK_H, -5.6), (x, TOP, -5.6), 0.55, rc=0.045, plates=3.0)
    box('steel', (x, DECK_H + 0.04, -5.6), (1.0, 0.08, 1.0))
    cyl('alu', (x, TOP, -4.5), (x, TOP, -5.6), 0.05)
    for y in (SY + SH / 2 + 0.1, SY - SH / 2 - 0.1):
        box('steel', (x, y, -5.0), (0.3, 0.3, 1.2))
truss((-9.3, TOP - 0.05, -5.6), (9.3, TOP - 0.05, -5.6), 0.5, rc=0.04, plates=3.1)
# the roof sheet, fascia and hoists
box('roof', (0, TOP + 0.36, -1.75), (29.0, 0.1, 5.9))
for z in (ZF + 0.38, ZB - 0.38):
    box('roof', (0, TOP + 0.25, z), (29.0, 0.4, 0.06))
for x in (-12.0, -6.0, 6.0, 12.0):
    for z in (ZF, ZB):
        box('steel', (x, TOP - 0.8, z), (0.55, 0.5, 0.5))
        cyl('steel', (x, TOP - 0.55, z), (x, TOP - 0.1, z), 0.03, seg=6)
# the arch: two tubes tied by a lattice
N = 32
pts = [((i / N - 0.5) * (W - 2), TOP + ARCH * math.sin(math.pi * i / N)) for i in range(N + 1)]
for z in (ZF, ZB):
    for i in range(N):
        cyl('alu', (pts[i][0], pts[i][1], z), (pts[i + 1][0], pts[i + 1][1], z), 0.3, seg=10, smooth=True)
    for i in range(N + 1):
        ball('alu', (pts[i][0], pts[i][1], z), 0.3, 10)
for i in range(N):
    a, b = pts[i], pts[i + 1]
    if i % 2:
        cyl('alu', (a[0], a[1], ZF), (b[0], b[1], ZB), 0.06, seg=5)
    else:
        cyl('alu', (a[0], a[1], ZB), (b[0], b[1], ZF), 0.06, seg=5)
for i in range(0, N + 1, 4):
    cyl('alu', (pts[i][0], pts[i][1], ZF), (pts[i][0], pts[i][1], ZB), 0.08, seg=5)
# posts carrying the arch down to the roof
for x in (-TX, TX):
    cyl('alu', (x, TOP, ZF), (x, TOP + 0.3, ZF), 0.3, seg=10)

# ═════════════ LED wall frame, backing, chains ═════════════
box('steel', (0, SY, -4.58), (SW, SH, 0.3))
box('steel', (0, SY + SH / 2 + 0.17, -4.5), (SW + 0.7, 0.34, 0.55))
box('steel', (0, SY - SH / 2 - 0.17, -4.5), (SW + 0.7, 0.34, 0.55))
for s in (-1, 1):
    box('steel', (s * (SW / 2 + 0.17), SY, -4.5), (0.34, SH + 0.7, 0.55))
for s in (-1, 1):
    for dx in (-0.4, 0.4):
        cyl('steel', (s * 8.0 + dx, TOP - 0.1, ZB), (s * 8.0 + dx * 0.4, SY + SH / 2 + 0.34, -4.5), 0.025, seg=5)
# side screens on their poles
for s in (-1, 1):
    x = s * (W / 2 + 5.2)
    cy, ch = SY - 2.4, 9.2
    truss((x, 2.7, -0.9), (x, cy + ch / 2 + 1.0, -0.9), 0.55, rc=0.045, plates=3.0)
    box('steel', (x, 2.78, -0.9), (1.2, 0.08, 1.2))
    box('steel', (x, cy + ch / 2 + 1.0, -0.9), (0.9, 0.3, 0.9))
    box('steel', (x, cy, 0.12), (5.2, ch, 0.2))
    box('steel', (x, cy + ch / 2 + 0.12, 0.22), (5.6, 0.24, 0.5))
    box('steel', (x, cy - ch / 2 - 0.12, 0.22), (5.6, 0.24, 0.5))
    for sx in (-1, 1):
        box('steel', (x + sx * 2.72, cy, 0.22), (0.24, ch + 0.5, 0.5))
    for y in (cy + ch / 2 - 0.5, cy - ch / 2 + 0.5):
        box('steel', (x, y, -0.4), (0.3, 0.3, 1.0))
# banner bars and drapes either side of the wall
for s in (-1, 1):
    x = s * (SW / 2 + 2.6)
    box('steel', (x, TOP - 0.62, -3.6), (3.7, 0.08, 0.08))
    for dx in (-1.5, 1.5):
        cyl('steel', (x + dx, TOP - 0.62, -3.6), (x + dx, TOP - 0.3, -4.2), 0.015, seg=4)
    for i in range(22):
        xx = s * (10.0 + i * 0.2) + 0.05
        box('drape', (xx, (TOP - 0.5 + DECK_H) / 2, -5.0 + (0.1 if i % 2 else 0)), (0.19, TOP - 0.5 - DECK_H, 0.06))

# ═════════════ moving heads, lasers ═════════════
box('steel', (0, TOP + 0.43, 1.6), (28.0, 0.05, 0.8))
HEAD_Y = TOP + 1.0
for i in range(10):
    x = (i / 9 - 0.5) * 26.0
    box('steel', (x, TOP + 0.55, 1.6), (0.4, 0.18, 0.4))
    for sx in (-1, 1):
        box('steel', (x + sx * 0.27, TOP + 0.8, 1.6), (0.06, 0.52, 0.14))
    # the head, in its own object, pivot at its centre, lens toward local -y
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=14, radius1=0.22, radius2=0.17, depth=0.46)
    for f in bm.faces:
        f.material_index = 1 if f.normal.z < -0.9 else 0  # the lens end faces local -Z (three's -y)
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0.0, 0.0, 0.3)) @ Matrix.Diagonal((0.34, 0.2, 0.2, 1.0)))
    me = bpy.data.meshes.new(f'head_{i}')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS['steel'])
    me.materials.append(MATS['lens'])
    o = bpy.data.objects.new(f'head_{i}', me)
    o.location = Tv((x, HEAD_Y, 1.6))
    col.objects.link(o)
# lasers sit on the roof
for i in range(8):
    x = (i / 7 - 0.5) * 6
    box('steel', (x, TOP + 0.58, -1.2), (0.5, 0.3, 0.6))
    box('lens', (x, TOP + 0.74, -1.2), (0.18, 0.02, 0.18))

# ═════════════ audio ═════════════
for s in (-1, 1):
    x = s * (W / 2 + 1.4)
    box('steel', (x, TOP - 1.2, 2.2), (2.5, 0.14, 1.9))
    cyl('steel', (x - 0.9, TOP, 2.2), (x - 0.9, TOP - 1.2, 2.2), 0.03, seg=5)
    cyl('steel', (x + 0.9, TOP, 2.2), (x + 0.9, TOP - 1.2, 2.2), 0.03, seg=5)
    box('steel', (s * (TX + 1.5), TOP, 2.2), (3.2, 0.3, 0.3))
    for i in range(8):
        y = TOP - 2.0 - i * 0.95
        R = rot('X', -i * 0.035)
        box('speaker', (x, y, 2.2), (2.2, 0.9, 1.6), R)
        box('grille', (x, y, 2.2 + 0.8), (2.0, 0.72, 0.04), R)
        for sx in (-1, 1):
            box('steel', (x + sx * 1.12, y, 2.2), (0.05, 0.8, 1.2), R)
    # ground stacks of subs
    sx0 = s * (W / 2 - 3)
    for ix in (-1, 0, 1):
        for iy in range(2):
            c = (sx0 + ix * 1.2, 0.6 + iy * 1.2 + 0.1, 8.4)
            box('speaker', c, (1.18, 1.18, 1.3))
            box('grille', (c[0], c[1], c[2] + 0.66), (1.0, 1.0, 0.04))
            box('steel', (c[0] - 0.4, c[1] + 0.35, c[2] + 0.66), (0.2, 0.05, 0.03))
# front-of-house barrier
for i in range(-8, 9):
    x = i * 2.4
    for sx in (-1.15, 1.15):
        box('steel', (x + sx, 0.62, 10.5), (0.06, 1.1, 0.06))
        box('steel', (x + sx, 0.14, 10.5), (0.1, 0.06, 0.9))
    cyl('steel', (x - 1.15, 1.12, 10.5), (x + 1.15, 1.12, 10.5), 0.035, seg=6)
    cyl('steel', (x - 1.15, 0.62, 10.5), (x + 1.15, 0.62, 10.5), 0.03, seg=6)
    cyl('steel', (x - 1.15, 0.2, 10.5), (x + 1.15, 0.2, 10.5), 0.03, seg=6)
    box('steel', (x, 0.67, 10.5), (2.3, 0.9, 0.02))

# ═════════════ the deck's furniture ═════════════
# DJ riser and console
box('deck_black', (0, DECK_H + 0.5, -1.5), (7.0, 1.0, 3.4))
box('deck_top', (0, DECK_H + 1.02, -1.5), (7.1, 0.06, 3.5))
box('glow', (0, DECK_H + 0.55, 0.22), (6.2, 0.5, 0.04))
box('steel', (0, DECK_H + 1.6, -1.3), (3.2, 1.1, 1.1))
box('glow', (0, DECK_H + 1.5, -0.74), (2.9, 0.5, 0.03))
box('steel', (0, DECK_H + 2.2, -1.3), (3.3, 0.08, 1.2))
for sx in (-1, 1):
    cyl('alu', (sx * 1.0, DECK_H + 2.25, -1.3), (sx * 1.0, DECK_H + 2.29, -1.3), 0.3, seg=18)
    cyl('steel', (sx * 1.0, DECK_H + 2.29, -1.3), (sx * 1.0, DECK_H + 2.31, -1.3), 0.26, seg=18)
box('steel', (0, DECK_H + 2.28, -1.3), (0.62, 0.08, 0.7))
for i in range(4):
    box('lens', (-0.2 + i * 0.13, DECK_H + 2.33, -1.3), (0.03, 0.02, 0.4))
box('steel', (-1.6, DECK_H + 2.4, -1.5), (0.45, 0.02, 0.3), rot('X', -0.35))
# a couple of floor monitors on the riser
for sx in (-3.4, 3.4):
    hull('speaker', [(sx + dx, y, z) for dx in (-0.4, 0.4) for (y, z) in ((DECK_H + 1.06, 0.1), (DECK_H + 1.06, -0.5), (DECK_H + 1.45, -0.5), (DECK_H + 1.18, 0.1))])
# wedge monitors along the front
for x in (-11.0, -6.5, -2.2, 2.2, 6.5, 11.0):
    hull('speaker', [(x + dx, DECK_H + y, z) for dx in (-0.42, 0.42) for (y, z) in ((0.0, 4.4), (0.0, 3.8), (0.4, 3.8), (0.13, 4.4))])
    for dx in (-0.4, 0.4):
        pass
# backline: drum kit on a riser (right), amps (left)
box('deck_black', (8.0, DECK_H + 0.2, -2.5), (4.2, 0.4, 3.2))
box('deck_top', (8.0, DECK_H + 0.42, -2.5), (4.3, 0.05, 3.3))
dk = DECK_H + 0.45
cyl('steel', (8.0, dk + 0.4, -2.0), (8.0, dk + 0.4, -2.55), 0.36, seg=20)
cyl('lens', (8.0, dk + 0.4, -2.0), (8.0, dk + 0.4, -1.99), 0.3, seg=20)
for (x, y, z, r) in ((7.55, dk + 0.8, -2.0, 0.2), (8.45, dk + 0.8, -2.0, 0.2), (8.9, dk + 0.4, -1.6, 0.26), (7.1, dk + 0.25, -1.55, 0.18)):
    cyl('steel', (x, y, z), (x, y + 0.2, z), r, seg=16)
    cyl('alu', (x, y + 0.2, z), (x, y + 0.205, z), r * 0.92, seg=16)
for (x, y, z, r) in ((7.0, dk + 1.15, -2.3, 0.28), (9.1, dk + 1.1, -2.7, 0.3)):
    cyl('brass', (x, y, z), (x, y + 0.03, z), r, seg=16)
    cyl('steel', (x, dk, z), (x, y, z), 0.015, seg=4)
cyl('steel', (7.6, dk, -1.2), (7.6, dk + 0.4, -1.2), 0.02, seg=4)
for x in (-9.0, -6.6):
    box('speaker', (x, DECK_H + 0.65, -2.6), (1.0, 1.3, 0.55))
    box('grille', (x, DECK_H + 0.65, -2.6 + 0.28), (0.86, 1.1, 0.03))
    box('speaker', (x, DECK_H + 1.55, -2.6), (1.0, 0.5, 0.45))
# mic stands
for x in (-3.0, 0.0, 3.0):
    cyl('steel', (x, DECK_H, 3.0), (x, DECK_H + 0.04, 3.0), 0.2, seg=12)
    cyl('steel', (x, DECK_H, 3.0), (x, DECK_H + 1.5, 3.0), 0.018, seg=6)
    cyl('steel', (x, DECK_H + 1.5, 3.0), (x, DECK_H + 1.62, 2.75), 0.015, seg=6)
    cyl('alu', (x, DECK_H + 1.62, 2.75), (x, DECK_H + 1.72, 2.72), 0.035, 0.05, seg=10)

# ═════════════ flame projectors ═════════════
FLAMES = [(-13.2, DECK_H, 5.3), (-11.0, DECK_H, 5.3), (-6.5, DECK_H, 5.3), (-4.3, DECK_H, 5.3), (4.3, DECK_H, 5.3), (6.5, DECK_H, 5.3), (11.0, DECK_H, 5.3), (13.2, DECK_H, 5.3)]


def flame_head(x, y, z, big=False):
    sc_ = 1.25 if big else 1.0
    box('steel', (x, y + 0.03, z), (0.8 * sc_, 0.06, 0.8 * sc_))
    box('flame_red', (x, y + 0.36, z), (0.5 * sc_, 0.6, 0.5 * sc_))
    box('steel', (x, y + 0.71, z), (0.58 * sc_, 0.06, 0.58 * sc_))
    cyl('brass', (x, y + 0.74, z), (x, y + 1.12 * sc_, z), 0.13 * sc_, 0.07 * sc_, seg=10)
    cyl('steel', (x, y + 1.12 * sc_, z), (x, y + 1.15 * sc_, z), 0.1 * sc_, seg=10)
    cyl('flame_red', (x - 0.3 * sc_, y + 0.2, z), (x + 0.3 * sc_, y + 0.2, z), 0.04, seg=6)
    ball('lens', (x + 0.16 * sc_, y + 0.78 * sc_, z + 0.14 * sc_), 0.03, 6)
    return (x, y + 1.15 * sc_, z)


for i, (x, y, z) in enumerate(FLAMES):
    cyl('steel', (x, y, z), (x, y + 0.02, z - 1.1), 0.03, seg=5)
    empty(f'flame_{i}', flame_head(x, y, z))
# two tall ones on the wings
for j, s in enumerate((-1, 1)):
    x, z = s * 18.0, 2.4
    truss((x, 2.65, z), (x, 4.6, z), 0.35, rc=0.04, rl=0.02, plates=0)
    box('steel', (x, 2.7, z), (0.9, 0.08, 0.9))
    empty(f'flame_{8 + j}', flame_head(x, 4.6, z, True))

# ═════════════ CO2 cannons ═════════════
CO2 = [(-15.0, DECK_H, 4.6), (-8.75, DECK_H, 5.6), (8.75, DECK_H, 5.6), (15.0, DECK_H, 4.6), (-3.0, DECK_H + 1.04, 0.0), (3.0, DECK_H + 1.04, 0.0)]
for i, (x, y, z) in enumerate(CO2):
    box('steel', (x, y + 0.03, z), (0.5, 0.06, 0.5))
    cyl('alu', (x, y + 0.06, z), (x, y + 0.6, z), 0.1, seg=12)
    cyl('steel', (x, y + 0.6, z), (x, y + 0.78, z), 0.1, 0.15, seg=12)
    cyl('steel', (x, y + 0.2, z), (x + 0.35, y + 0.1, z - 0.3), 0.03, seg=5)
    empty(f'co2_{i}', (x, y + 0.8, z))

# ═════════════ firework racks on the roof ═════════════
LAUNCH = []


def rack(cx, cy, cz, cols, rows, tilt, sx, sz):
    """cols x rows of mortar tubes on a frame, tipped by `tilt` radians about z."""
    box('steel', (cx, cy + 0.06, cz), (cols * 0.22 + 0.2, 0.1, rows * 0.22 + 0.2))
    for ix in range(cols):
        for iz in range(rows):
            x = cx + (ix - (cols - 1) / 2) * 0.22
            z = cz + (iz - (rows - 1) / 2) * 0.22
            a = Vector((x, cy + 0.1, z))
            lean = tilt + (ix - (cols - 1) / 2) * 0.06 * (1 if tilt >= 0 else -1)
            b = a + Vector((math.sin(lean), math.cos(lean), 0)) * 0.95
            cyl('steel', a, b, 0.075, seg=8)
            cyl('brass', b - (b - a).normalized() * 0.06, b, 0.085, seg=8)
            LAUNCH.append(b)
    for k in range(2):
        box('steel', (cx, cy + 0.35 + k * 0.4, cz), (cols * 0.22 + 0.04, 0.03, rows * 0.22 + 0.04), rot('Z', tilt))


rack(-TX, TOP + 0.45, -1.75, 4, 4, -0.28, 1, 1)
rack(TX, TOP + 0.45, -1.75, 4, 4, 0.28, 1, 1)
rack(0.0, TOP + ARCH + 0.62, -1.75, 5, 3, 0.0, 1, 1)
box('steel', (0, TOP + ARCH + 0.3, -1.75), (3.2, 0.12, 5.9))
for i, p in enumerate(LAUNCH):
    empty(f'launcher_{i}', p)

# ═════════════ flush to objects and export ═════════════
for name, bm in BM.items():
    me = bpy.data.meshes.new('m_' + name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[name])
    o = bpy.data.objects.new('m_' + name, me)
    col.objects.link(o)

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
kw = dict(filepath=OUT, export_format='GLB', export_apply=True, export_cameras=False, export_lights=False)
try:
    bpy.ops.export_scene.gltf(**kw)
except TypeError:
    for k in ('export_cameras', 'export_lights'):
        kw.pop(k, None)
    bpy.ops.export_scene.gltf(**kw)
tris = sum(len(o.data.polygons) for o in col.objects if o.type == 'MESH')
print('PRONITE OK', OUT, 'objects', len(col.objects), 'faces', tris, 'launchers', len(LAUNCH))
