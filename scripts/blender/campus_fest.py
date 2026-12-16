"""
The campus map's fest ground (combined FOOTBALL + HOCKEY GROUND), built to the organisers' blueprint (2026-12-16):
a pro-nite stage facing west with a thrust into the pit, the front-of-house tower, a camera riser, food stalls,
experience-zone tents, the informals arena, green-room cabins, a generator, entry gates and three rides.

Run headless:
  "D:/New folder/blender.exe" -b --factory-startup -P scripts/blender/campus_fest.py -- asset-src/blender/campus_fest_raw.glb
then
  node scripts/blender/pack-glb.mjs asset-src/blender/campus_fest_raw.glb public/models/campus-fest.glb --keep-nodes --float-positions

Every piece is modelled in THREE.JS axes (x right, y up, z toward its front) and mapped to Blender's Z-up on the way
in (b = (x, -z, y)), so the glTF exporter's Y-up conversion hands the same numbers back. Each piece is an empty at
the origin (its footprint centred on it, on the ground) holding one mesh per material, so the map can place it, or
instance it, with its own matrices. Moving parts are empties inside their ride, at their pivot.

The code (src/campus/three/FestNight.tsx) reads these names:
  pieces     stage foh cam_riser stall tent arena cabin gate genset carousel ship drop_tower
  movers     carousel_spin (turns about y), ship_swing (swings about x, at the axle), drop_ring (rides up and down y)
  materials  glow (show-coloured LED trim), bulb (marquee bulbs), lens, canvas (tinted per stall / tent), glass
Stage numbers the code also uses: deck 24 x 10 m at 2.4 m, thrust 7.5 x 9.4 m, truss top 16 m, LED wall 16 x 9 m
centred (0, 8.1, -4.55), side screens 7.2 x 4.05 m at (+-22.4, 9.6, 0.25), front truss z 3.8.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

random.seed(2027)
OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.join(os.getcwd(), 'campus_fest_raw.glb')

Tm = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
Ti = Tm.inverted()


def Tv(v):
    return Tm @ Vector(v)


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = bpy.data.collections.new('CampusFest')
sc.collection.children.link(col)

MATS = {}


def material(name, color, metal=0.0, rough=0.6, emit=None, strength=2.0):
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


material('deck', (0.045, 0.04, 0.055), 0.1, 0.7)
material('decktop', (0.09, 0.085, 0.1), 0.35, 0.4)
material('steel', (0.11, 0.115, 0.13), 0.85, 0.5)
material('alu', (0.62, 0.65, 0.7), 0.95, 0.32)
material('speaker', (0.03, 0.03, 0.036), 0.1, 0.85)
material('drape', (0.014, 0.012, 0.018), 0.0, 1.0)
material('roof', (0.025, 0.025, 0.03), 0.2, 0.7)
material('glow', (0.9, 0.9, 0.9), 0.0, 0.4, emit=(1, 1, 1), strength=3)
material('lens', (1, 0.97, 0.9), 0.0, 0.2, emit=(1, 0.95, 0.85), strength=5)
material('bulb', (1, 0.85, 0.6), 0.0, 0.3, emit=(1, 0.8, 0.5), strength=4)
material('canvas', (0.86, 0.83, 0.77), 0.0, 0.85)
material('wall', (0.16, 0.12, 0.14), 0.0, 0.9)
material('wood', (0.36, 0.24, 0.14), 0.0, 0.7)
material('cabin', (0.74, 0.74, 0.72), 0.2, 0.6)
material('glass', (0.06, 0.08, 0.11), 0.0, 0.15, emit=(1, 0.78, 0.5), strength=0.8)
material('teal', (0.05, 0.4, 0.44), 0.35, 0.45)
material('gold', (0.76, 0.56, 0.2), 0.85, 0.3)
material('purple', (0.3, 0.12, 0.46), 0.2, 0.5)
material('horse', (0.86, 0.81, 0.72), 0.0, 0.5)
material('hull', (0.34, 0.2, 0.11), 0.0, 0.7)
material('genset', (0.12, 0.22, 0.15), 0.4, 0.55)
material('carpet', (0.13, 0.08, 0.15), 0.0, 0.95)
material('flag', (0.92, 0.72, 0.26), 0.0, 0.7)

BM = {}
PIECE = None  # the piece being built


def bm_of(m):
    key = (PIECE, m)
    if key not in BM:
        BM[key] = bmesh.new()
    return BM[key]


# ───────────── primitives (three.js coordinates in, Blender out) ─────────────
def box(m, c, s, R=None):
    """Axis box centred on c with size s=(x, y, z); R an optional 3x3 rotation in three.js space."""
    Rb = (Tm @ (R if R is not None else Matrix.Identity(3)) @ Ti).to_4x4()
    M = Matrix.Translation(Tv(c)) @ Rb @ Matrix.Diagonal((s[0], s[2], s[1], 1.0))
    bmesh.ops.create_cube(bm_of(m), size=1.0, matrix=M)


def cyl(m, a, b, r0, r1=None, seg=8, caps=True):
    A, B = Tv(a), Tv(b)
    d = B - A
    L = d.length
    if L < 1e-6:
        return
    rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
    M = Matrix.Translation((A + B) / 2) @ rot
    bmesh.ops.create_cone(bm_of(m), cap_ends=caps, cap_tris=False, segments=seg, radius1=r0, radius2=r0 if r1 is None else r1, depth=L, matrix=M)


def ball(m, c, r, seg=8):
    bmesh.ops.create_uvsphere(bm_of(m), u_segments=seg, v_segments=max(4, seg // 2), radius=r, matrix=Matrix.Translation(Tv(c)))


def hull(m, pts):
    bm = bm_of(m)
    vs = [bm.verts.new(Tv(p)) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)


def quad_strip(m, rows):
    """A surface through rows of points (each row a list of three.js points), double-sided by thickness-free faces."""
    bm = bm_of(m)
    V = [[bm.verts.new(Tv(p)) for p in row] for row in rows]
    for a, b in zip(V, V[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))


def pyramid(m, x0, x1, z0, z1, y0, apex, sag=0.0):
    """A four-sided canopy roof from the eave rectangle at y0 up to `apex` (three.js point)."""
    bm = bm_of(m)
    c = [Vector((x0, y0, z0)), Vector((x1, y0, z0)), Vector((x1, y0, z1)), Vector((x0, y0, z1))]
    top = bm.verts.new(Tv(apex))
    ring = [bm.verts.new(Tv(p)) for p in c]
    # the underside on its own vertices a couple of cm lower: canopies are seen from under too
    dn = Vector((0, -0.02, 0))
    top2 = bm.verts.new(Tv(Vector(apex) + dn))
    ring2 = [bm.verts.new(Tv(p + dn)) for p in c]
    for i in range(4):
        bm.faces.new((ring[i], ring[(i + 1) % 4], top))
        bm.faces.new((ring2[(i + 1) % 4], ring2[i], top2))


def basis(u):
    u = Vector(u).normalized()
    ref = Vector((0, 1, 0)) if abs(u.y) < 0.9 else Vector((1, 0, 0))
    p = u.cross(ref).normalized()
    q = u.cross(p).normalized()
    return p, u, q


def truss(a, b, w=0.6, rc=0.045, rl=0.022, mat_='alu'):
    """A square box truss from a to b (light: four-sided chords, three-sided lacing, no plates)."""
    a, b = Vector(a), Vector(b)
    p, u, q = basis(b - a)
    L = (b - a).length
    h = w / 2
    corners = [(p + q) * h, (-p + q) * h, (-p - q) * h, (p - q) * h]
    n = max(1, int(round(L / w)))
    st = L / n
    for c in corners:
        cyl(mat_, a + c, b + c, rc, seg=4, caps=False)
    for i in range(n):
        p0, p1 = a + u * (st * i), a + u * (st * (i + 1))
        for k in range(4):
            c0, c1 = corners[k], corners[(k + 1) % 4]
            if (i + k) % 2 == 0:
                cyl(mat_, p0 + c0, p1 + c1, rl, seg=3, caps=False)
            else:
                cyl(mat_, p0 + c1, p1 + c0, rl, seg=3, caps=False)


def rails(m, pts, y0, y1, posts=True, r=0.03):
    """A handrail along a polyline (three.js xz points), top at y1 and mid at (y0+y1)/2, posts at the points."""
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        cyl(m, (ax, y1, az), (bx, y1, bz), r, seg=5, caps=False)
        cyl(m, (ax, (y0 + y1) / 2, az), (bx, (y0 + y1) / 2, bz), r * 0.8, seg=5, caps=False)
    if posts:
        for (x, z) in pts:
            cyl(m, (x, y0, z), (x, y1, z), r, seg=5, caps=False)


def rot_y(a):
    return Matrix.Rotation(a, 3, 'Y')


EMPTIES = {}


def piece(name, parent=None, at=(0, 0, 0)):
    """Start a piece: an empty at `at` (relative to `parent`), which its meshes hang from."""
    global PIECE
    PIECE = name
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = 'PLAIN_AXES'
    e.location = Tv(at)
    col.objects.link(e)
    if parent:
        e.parent = EMPTIES[parent]
    EMPTIES[name] = e


# ═══════════════════════════════════════ the pro-nite stage ═══════════════════════════════════════
# origin: middle of the deck's front-to-back span on the ground; faces +z (west, on the map)
W, D, DECK_H = 24.0, 10.0, 2.4
TOP = 16.0
TX = W / 2 - 0.6
ZF, ZB = 3.8, -4.4
piece('stage')
# the ground pad under the whole rig
box('decktop', (0, 0.035, 1.5), (44.0, 0.06, 15.0))
# deck and thrust
box('deck', (0, DECK_H / 2 - 0.05, 0), (W - 0.2, DECK_H - 0.1, D - 0.2))
box('decktop', (0, DECK_H - 0.05, 0), (W, 0.1, D))
box('deck', (0, DECK_H / 2 - 0.05, 9.7), (7.3, DECK_H - 0.1, 9.4))
box('decktop', (0, DECK_H - 0.05, 9.7), (7.5, 0.1, 9.4))
# the black skirt round the front and the thrust
for (cx, cz, sx, sz) in [(-7.95, D / 2 + 0.03, 8.1, 0.06), (7.95, D / 2 + 0.03, 8.1, 0.06), (-3.78, 9.7, 0.06, 9.4), (3.78, 9.7, 0.06, 9.4), (0, 14.43, 7.5, 0.06)]:
    box('drape', (cx, DECK_H / 2 - 0.1, cz), (sx, DECK_H - 0.2, sz))
# LED trim on every front edge (show-coloured in code)
for (cx, cz, sx, sz) in [(-7.9, D / 2 + 0.07, 8.3, 0.05), (7.9, D / 2 + 0.07, 8.3, 0.05), (-3.81, 9.7, 0.05, 9.4), (3.81, 9.7, 0.05, 9.4), (0, 14.46, 7.6, 0.05)]:
    box('glow', (cx, DECK_H - 0.16, cz), (sx, 0.09, sz))
# wings (monitor world stage left, the guests' riser stage right), with rails
for s in (-1, 1):
    box('deck', (s * 15.2, 1.0, -0.6), (6.4, 2.0, 7.4))
    box('decktop', (s * 15.2, 2.04, -0.6), (6.5, 0.08, 7.5))
    rails('steel', [(s * 12.2, 2.85), (s * 18.25, 2.85), (s * 18.25, -4.15)], 2.08, 3.15)
# stairs up the back corners, for the artists
for s in (-1, 1):
    for k in range(4):
        h = DECK_H * (4 - k) / 4
        box('decktop', (s * 9.0, h / 2, -D / 2 - 0.45 - k * 0.6), (2.2 - 0.03 * k, h, 0.6))
    rails('steel', [(s * 10.1, -D / 2 - 0.2), (s * 10.1, -D / 2 - 2.6)], DECK_H, DECK_H + 1.0, posts=False)
# towers, top grid and the arched roof
for x in (-TX, TX):
    for z in (ZF, ZB):
        truss((x, DECK_H, z), (x, TOP, z), 0.6)
        box('steel', (x, DECK_H + 0.04, z), (1.1, 0.08, 1.1))
        box('steel', (x, TOP, z), (0.9, 0.6, 0.9))
for z in (ZF, -0.3, ZB):
    truss((-TX - 0.4, TOP, z), (TX + 0.4, TOP, z), 0.55)
for x in (-TX, TX):
    truss((x, TOP, ZF), (x, TOP, ZB), 0.55)
N = 16
arch = lambda t: TOP + 0.45 + 3.2 * math.sin(math.pi * t)
rows = []
for z in (ZF + 0.9, ZB - 0.7):
    rows.append([((t / N - 0.5) * (W + 1.0), arch(t / N), z) for t in range(N + 1)])
    for i in range(N):
        a, b = rows[-1][i], rows[-1][i + 1]
        cyl('alu', a, b, 0.11, seg=6, caps=False)
quad_strip('roof', rows)
quad_strip('roof', [rows[1], rows[0]])
# the arch's lattice ties down to the grid
for i in range(1, N, 2):
    t = i / N
    x = (t - 0.5) * (W + 1.0)
    for z in (ZF + 0.9, ZB - 0.7):
        cyl('alu', (x, TOP + 0.3, z), (x, arch(t), z), 0.04, seg=4, caps=False)
# moving heads along the front truss and the mid truss (beams are drawn in code from these)
for i in range(12):
    x = -11 + i * 2
    for z in (ZF, -0.3):
        box('steel', (x, TOP - 0.62, z), (0.42, 0.46, 0.42))
        ball('lens', (x, TOP - 0.92, z), 0.16, seg=6)
# the LED wall's frame and the black drape behind it
box('drape', (0, (DECK_H + TOP) / 2, -4.95), (W - 1.4, TOP - DECK_H, 0.12))
for (cx, cy, sx, sy) in [(0, 8.1 + 4.65, 16.6, 0.3), (0, 8.1 - 4.65, 16.6, 0.3), (-8.3, 8.1, 0.3, 9.0), (8.3, 8.1, 0.3, 9.0)]:
    box('steel', (cx, cy, -4.72), (sx, sy, 0.3))
for x in (-6.0, 0.0, 6.0):
    cyl('steel', (x, TOP, -4.6), (x, 8.1 + 4.8, -4.6), 0.035, seg=4)
# side screens on their own goal-post trusses
for s in (-1, 1):
    truss((s * 18.9, 0, 0.25), (s * 18.9, 12.35, 0.25), 0.5)
    truss((s * 25.9, 0, 0.25), (s * 25.9, 12.35, 0.25), 0.5)
    truss((s * 18.6, 12.6, 0.25), (s * 26.2, 12.6, 0.25), 0.5)
    box('steel', (s * 22.4, 9.6, 0.02), (7.5, 4.3, 0.2))
    for x in (18.9, 25.9):
        box('steel', (s * x, 0.05, 0.25), (1.2, 0.1, 1.2))
# line arrays flown in front of the towers, subs on the ground either side of the thrust
for s in (-1, 1):
    box('steel', (s * 13.3, TOP - 1.0, 4.3), (1.6, 0.18, 1.3))
    for i in range(9):
        box('speaker', (s * 13.3, TOP - 1.6 - i * 0.82, 4.3 + i * 0.05), (1.4, 0.74, 1.05), Matrix.Rotation(-0.035 * i, 3, 'X'))
    for i in range(4):
        box('speaker', (s * (5.2 + i * 1.5), 0.67, 5.9), (1.3, 1.2, 1.0))
        box('speaker', (s * (5.2 + i * 1.5), 1.88, 5.9), (1.3, 1.2, 1.0))
# backline: the drum riser and the DJ booth, with LED fronts
box('deck', (-4.5, DECK_H + 0.3, -2.3), (3.2, 0.6, 2.6))
for (x, z, r) in [(-4.5, -2.6, 0.35), (-3.7, -1.9, 0.22), (-5.3, -1.9, 0.22), (-4.0, -3.0, 0.2), (-5.0, -3.0, 0.2)]:
    cyl('speaker', (x, DECK_H + 0.6, z), (x, DECK_H + 1.05, z), r, seg=10)
box('deck', (1.5, DECK_H + 0.55, -1.2), (3.4, 1.1, 1.3))
box('glow', (1.5, DECK_H + 0.55, -0.53), (3.3, 0.9, 0.04))
# floodlight towers stage-left and -right of the wings, aimed at the crowd
for s in (-1, 1):
    cyl('steel', (s * 19.8, 0, -3.5), (s * 19.8, 7.0, -3.5), 0.12, seg=6)
    box('steel', (s * 19.8, 7.2, -3.3), (1.4, 0.6, 0.4))

# ═══════════════════════════════════════ front of house ═══════════════════════════════════════
# a fenced 10 x 10 m riser with a two-level scaffold tower under a peaked tarp; faces +z (the stage)
piece('foh')
box('decktop', (0, 0.15, 0), (10.0, 0.3, 10.0))
c = 4.9
rails('steel', [(-1.2, -c), (-c, -c), (-c, c), (c, c), (c, -c), (1.2, -c)], 0.3, 1.35)
for x in (-3.0, 3.0):
    for z in (-2.2, 2.2):
        cyl('steel', (x, 0.3, z), (x, 6.3, z), 0.05, seg=5)
for y in (1.3, 3.4, 6.3):
    loop = [(-3, -2.2), (3, -2.2), (3, 2.2), (-3, 2.2), (-3, -2.2)]
    for (ax, az), (bx, bz) in zip(loop, loop[1:]):
        cyl('steel', (ax, y, az), (bx, y, bz), 0.035, seg=5, caps=False)
box('decktop', (0, 3.4, 0), (6.3, 0.12, 4.7))
rails('steel', [(-3.1, -2.3), (-3.1, 2.3), (3.1, 2.3), (3.1, -2.3)], 3.45, 4.45, posts=True)
# sound and light desks on the lower level, followspots on top
box('speaker', (-1.4, 1.0, 1.3), (2.4, 0.9, 1.0))
box('speaker', (1.4, 1.0, 1.3), (2.4, 0.9, 1.0))
box('glow', (-1.4, 1.48, 1.2), (2.2, 0.04, 0.8), Matrix.Rotation(-0.35, 3, 'X'))
box('glow', (1.4, 1.48, 1.2), (2.2, 0.04, 0.8), Matrix.Rotation(-0.35, 3, 'X'))
for x in (-1.8, 1.8):
    cyl('steel', (x, 3.46, 1.4), (x, 4.6, 1.4), 0.05, seg=5)
    cyl('alu', (x, 4.9, 1.0), (x, 4.9, 2.2), 0.24, 0.3, seg=10)
    ball('lens', (x, 4.9, 2.25), 0.22, seg=8)
pyramid('canvas', -3.5, 3.5, -2.7, 2.7, 6.3, (0, 7.6, 0))
box('wall', (0, 2.0, -2.25), (6.0, 1.4, 0.05))  # a scrim on the back

# ═══════════════════════════════════════ camera riser ═══════════════════════════════════════
piece('cam_riser')
for x in (-1.4, 1.4):
    for z in (-1.4, 1.4):
        cyl('steel', (x, 0, z), (x, 2.5, z), 0.045, seg=5)
for (a, b) in [((-1.4, 0.2, -1.4), (1.4, 2.3, -1.4)), ((-1.4, 0.2, 1.4), (1.4, 2.3, 1.4)), ((-1.4, 0.2, -1.4), (-1.4, 2.3, 1.4)), ((1.4, 0.2, -1.4), (1.4, 2.3, 1.4))]:
    cyl('steel', a, b, 0.03, seg=4)
box('decktop', (0, 2.5, 0), (3.1, 0.12, 3.1))
rails('steel', [(-1.5, -1.5), (-1.5, 1.5), (1.5, 1.5), (1.5, -1.5)], 2.56, 3.6)
for k in range(8):
    box('steel', (0, 0.3 + k * 0.3, -1.6), (0.6, 0.05, 0.05))
for x in (-0.3, 0.3):
    cyl('steel', (x, 0, -1.6), (x, 2.5, -1.6), 0.025, seg=4)
for a in range(3):
    ang = a * 2.094
    cyl('steel', (0, 3.6, 0.3), (0.55 * math.cos(ang), 2.56, 0.3 + 0.55 * math.sin(ang)), 0.025, seg=4)
box('speaker', (0, 3.85, 0.3), (0.5, 0.45, 0.9))
cyl('speaker', (0, 3.9, 0.75), (0, 3.9, 1.4), 0.14, 0.18, seg=10)

# ═══════════════════════════════════════ food stall ═══════════════════════════════════════
# 6.4 x 4.6 m: twin pop-up canopies over a counter; faces +z; the canopy is tinted per stall in code,
# the lit sign (code) sits on the board at (0, 3.25, 2.36)
piece('stall')
box('wall', (0, 1.3, -2.27), (6.28, 2.6, 0.06))
for s in (-1, 1):
    box('wall', (s * 3.17, 1.3, -0.1), (0.06, 2.6, 4.3))
box('wood', (0, 0.5, 1.85), (6.0, 1.0, 0.7))
box('decktop', (0, 1.03, 1.9), (6.2, 0.06, 0.85))
for x in (-3.25, 0.0, 3.25):
    for z in (-2.35, 2.25):
        cyl('alu', (x, 0, z), (x, 2.6, z), 0.04, seg=5)
pyramid('canvas', -3.25, 0.0, -2.35, 2.35, 2.6, (-1.62, 3.55, 0))
pyramid('canvas', 0.0, 3.25, -2.35, 2.35, 2.6, (1.62, 3.55, 0))
# valance round the eaves
for (cx, cz, sx, sz) in [(0, 2.36, 6.5, 0.03), (0, -2.36, 6.5, 0.03), (-3.26, 0, 0.03, 4.7), (3.26, 0, 0.03, 4.7)]:
    box('canvas', (cx, 2.45, cz), (sx, 0.32, sz))
box('speaker', (0, 3.25, 2.33), (4.1, 0.85, 0.06))
cyl('alu', (-2.0, 2.6, 2.33), (-2.0, 3.7, 2.33), 0.03, seg=4)
cyl('alu', (2.0, 2.6, 2.33), (2.0, 3.7, 2.33), 0.03, seg=4)

# ═══════════════════════════════════════ experience-zone tent ═══════════════════════════════════════
# 10 x 10 m pagoda, walled at the back and sides, open to +z; canvas tinted per tent in code
piece('tent')
box('carpet', (0, 0.035, 0), (10.0, 0.06, 10.0))
for (x, z) in [(-5.09, -5.09), (0, -5.09), (5.09, -5.09), (-5.09, 0), (5.09, 0), (-5.09, 5), (0, 5), (5.09, 5)]:
    cyl('alu', (x, 0, z), (x, 3.2, z), 0.06, seg=6)
box('canvas', (0, 1.6, -5.0), (10.0, 3.2, 0.05))
for s in (-1, 1):
    box('canvas', (s * 5.0, 1.6, 0), (0.05, 3.2, 10.0))
pyramid('canvas', -5.2, 5.2, -5.2, 5.2, 3.2, (0, 7.0, 0))
box('canvas', (0, 2.95, 5.15), (10.4, 0.5, 0.04))
cyl('alu', (0, 7.0, 0), (0, 8.6, 0), 0.04, seg=5)
box('flag', (0.55, 8.25, 0), (1.0, 0.6, 0.02))
# a table and display stands inside
box('wood', (0, 0.45, -3.2), (4.0, 0.9, 1.0))
for x in (-3.0, 3.0):
    box('speaker', (x, 1.0, -3.6), (1.2, 2.0, 0.4))

# ═══════════════════════════════════════ the informals arena ═══════════════════════════════════════
# the blueprint's ellipse, 25 x 18 m: a round stage under a ring truss, benches, a rope fence with three gaps
piece('arena')
A, B = 12.5, 9.0
box('carpet', (0, 0.025, 0), (2 * A - 3.0, 0.04, 2 * B - 3.0))
cyl('deck', (3.5, 0, 0), (3.5, 0.8, 0), 3.6, seg=24)
cyl('decktop', (3.5, 0.8, 0), (3.5, 0.86, 0), 3.7, seg=24)
cyl('glow', (3.5, 0.72, 0), (3.5, 0.78, 0), 3.72, seg=24, caps=False)
for k in range(3):
    box('decktop', (3.5 - 3.9 - k * 0.45, 0.8 * (3 - k) / 3 / 2, 0), (0.45, 0.8 * (3 - k) / 3, 2.2))
for a in range(4):
    ang = math.pi / 4 + a * math.pi / 2
    x, z = 3.5 + 4.4 * math.cos(ang), 4.4 * math.sin(ang)
    cyl('alu', (x, 0, z), (x, 6.2, z), 0.11, seg=6)
ring = [(3.5 + 4.4 * math.cos(2 * math.pi * i / 20), 6.2, 4.4 * math.sin(2 * math.pi * i / 20)) for i in range(21)]
for a_, b_ in zip(ring, ring[1:]):
    cyl('alu', a_, b_, 0.16, seg=6, caps=False)
    cyl('alu', (a_[0], 5.7, a_[2]), (b_[0], 5.7, b_[2]), 0.08, seg=5, caps=False)
for i in range(10):
    ang = 2 * math.pi * i / 10
    x, z = 3.5 + 4.4 * math.cos(ang), 4.4 * math.sin(ang)
    box('steel', (x, 5.45, z), (0.35, 0.4, 0.35))
# perimeter posts and ropes, open east (to the stage), west and south
posts = []
M_ = 44
for i in range(M_ + 1):
    t = 2 * math.pi * i / M_
    posts.append((A * math.cos(t), B * math.sin(t), t))
for (x0, z0, t0), (x1, z1, t1) in zip(posts, posts[1:]):
    tm = (t0 + t1) / 2
    gap = min(abs(tm - g) for g in (0.0, math.pi, math.pi / 2, 2 * math.pi)) < 0.2
    if gap:
        continue
    cyl('gold', (x0, 0.95, z0), (x1, 0.95, z1), 0.025, seg=4, caps=False)
    cyl('alu', (x0, 0, z0), (x0, 1.05, z0), 0.04, seg=5)
    ball('gold', (x0, 1.08, z0), 0.07, seg=6)
# benches round the inside, facing the stage
for i in range(9):
    t = math.pi * 0.55 + (i / 8) * math.pi * 0.9
    x, z = -2.0 + 7.0 * math.cos(t) * 1.15, 6.0 * math.sin(t)
    R = rot_y(math.atan2(3.5 - x, 0 - z) + math.pi / 2)
    box('wood', (x, 0.45, z), (2.4, 0.08, 0.45), R)
    box('wood', (x, 0.22, z), (2.2, 0.44, 0.1), R)

# ═══════════════════════════════════════ green-room cabin ═══════════════════════════════════════
piece('cabin')
box('cabin', (0, 1.4, 0), (7.0, 2.6, 3.0))
box('steel', (0, 2.78, 0), (7.3, 0.16, 3.3))
box('speaker', (-2.2, 1.15, 1.51), (0.95, 2.0, 0.04))
for x in (0.3, 2.3):
    box('glass', (x, 1.6, 1.51), (1.3, 0.9, 0.04))
box('cabin', (3.0, 2.0, -1.62), (0.9, 0.6, 0.3))
for k in range(3):
    box('decktop', (-2.2, 0.1 + k * 0.1, 1.685 + 0.25 * (2 - k)), (1.2 - 0.04 * k, 0.2 + k * 0.2, 0.25))
box('steel', (0, 0.07, 0), (7.1, 0.14, 3.1))

# ═══════════════════════════════════════ entry gate ═══════════════════════════════════════
# a 12 m truss arch over the way in (sign in code at (0, 7.0, 0.42), 11 x 1.8 m), ticket booths, queue rails; faces +z
piece('gate')
for s in (-1, 1):
    truss((s * 6.0, 0, 0), (s * 6.0, 8.05, 0), 0.7)
    box('steel', (s * 6.0, 0.06, 0), (1.3, 0.12, 1.3))
    cyl('alu', (s * 6.0, 8.75, 0), (s * 6.0, 11.0, 0), 0.05, seg=5)
    box('flag', (s * 6.0 + s * 0.8, 10.4, 0), (1.5, 1.0, 0.02))
truss((-6.4, 8.4, 0), (6.4, 8.4, 0), 0.7)
box('steel', (0, 7.0, 0.3), (11.4, 2.0, 0.16))
for s in (-1, 1):
    box('cabin', (s * 8.6, 1.2, 0.4), (2.2, 2.4, 2.0))
    box('steel', (s * 8.6, 2.5, 0.6), (2.6, 0.12, 2.5))
    box('glass', (s * 8.6, 1.5, 1.42), (1.4, 0.8, 0.04))
for s in (-1, 1):
    for x in (s * 1.6, s * 4.4):
        rails('alu', [(x, 1.0), (x, 7.0)], 0.0, 1.0, r=0.035)

# ═══════════════════════════════════════ generator ═══════════════════════════════════════
piece('genset')
box('steel', (0, 0.12, 0), (5.4, 0.24, 2.2))
box('genset', (0, 1.32, 0), (5.0, 2.2, 2.0))
for x in (-1.6, 0.0, 1.6):
    box('steel', (x, 1.3, 1.01), (1.2, 1.4, 0.03))
cyl('steel', (1.8, 2.42, -0.5), (1.8, 3.6, -0.5), 0.13, seg=8)
cyl('wood', (-3.6, 0.6, -0.5), (-3.6, 0.6, 0.5), 0.6, seg=12)

# ═══════════════════════════════════════ ride: carousel ═══════════════════════════════════════
piece('carousel')
cyl('deck', (0, 0, 0), (0, 0.35, 0), 6.8, seg=24)
for k in range(3):
    box('decktop', (0, 0.06 + k * 0.06, 7.0 + 0.4 * (2 - k)), (2.4 - 0.04 * k, 0.12 + k * 0.12, 0.4))
piece('carousel_spin', 'carousel', (0, 0.35, 0))
cyl('decktop', (0, 0, 0), (0, 0.25, 0), 6.3, seg=24)
cyl('gold', (0, 0.25, 0), (0, 5.6, 0), 0.9, seg=12)
cyl('teal', (0, 5.0, 0), (0, 5.4, 0), 6.7, seg=24)
cyl('teal', (0, 5.4, 0), (0, 7.4, 0), 6.7, 0.5, seg=24)
cyl('gold', (0, 7.4, 0), (0, 8.4, 0), 0.08, 0.02, seg=6)
ball('gold', (0, 7.55, 0), 0.45, seg=10)
cyl('bulb', (0, 4.92, 0), (0, 5.02, 0), 6.75, seg=24, caps=False)
for i in range(24):
    t = 2 * math.pi * i / 24
    box('canvas', (6.72 * math.cos(t), 4.78, 6.72 * math.sin(t)), (0.6, 0.45, 0.05), rot_y(-t + math.pi / 2))
for i in range(12):
    t = 2 * math.pi * i / 12
    x, z = 4.6 * math.cos(t), 4.6 * math.sin(t)
    cyl('gold', (x, 0.25, z), (x, 5.0, z), 0.05, seg=5)
    y = 1.25 + 0.4 * (i % 3)
    R = rot_y(-t)
    box('horse', (x, y, z), (0.32, 0.6, 1.5), R)  # body
    hx, hz = x + 0.75 * math.sin(t), z - 0.75 * math.cos(t)
    box('horse', (hx, y + 0.45, hz), (0.26, 0.7, 0.4), R)  # neck and head
    box('gold', (x, y + 0.36, z), (0.36, 0.08, 0.6), R)  # saddle
    for (lx, lz) in [(-0.1, -0.55), (0.1, -0.55), (-0.1, 0.55), (0.1, 0.55)]:
        px = x + lx * math.cos(t) - lz * math.sin(t)
        pz = z + lx * math.sin(t) + lz * math.cos(t)
        cyl('horse', (px, y - 0.25, pz), (px, y - 0.75, pz), 0.05, seg=4)

# ═══════════════════════════════════════ ride: pirate ship ═══════════════════════════════════════
piece('ship')
AX = 12.5
box('decktop', (0, 0.15, 0), (12.0, 0.3, 20.0))
for s in (-1, 1):
    for z in (-7.5, 7.5):
        cyl('teal', (s * 4.6, 0.3, z), (s * 3.9, AX, 0), 0.32, seg=8)
    cyl('teal', (s * 4.4, 4.0, -5.1), (s * 4.4, 4.0, 5.1), 0.18, seg=6)
    box('gold', (s * 3.85, AX, 0), (0.9, 1.0, 1.0))
cyl('gold', (-3.9, AX, 0), (3.9, AX, 0), 0.22, seg=10)
for k in range(4):
    box('decktop', (0, 0.15 + k * 0.25, 10.4 + 0.5 * (3 - k)), (3.0 - 0.04 * k, 0.3 + k * 0.5, 0.5))
piece('ship_swing', 'ship', (0, AX, 0))
for s in (-1, 1):
    for z in (-1.8, 1.8):
        cyl('gold', (s * 3.2, 0, 0), (s * 1.9, -8.3, z), 0.14, seg=6)
# the hull: a long boat, ends swept up, open on top with rows of seats
pts = []
for i in range(13):
    u = i / 12 - 0.5
    z = u * 13.0
    lift = 2.4 * (2 * u) ** 2
    half = 2.0 * (1 - (2 * u) ** 6)
    pts += [(-half, -9.8 + lift, z), (half, -9.8 + lift, z), (-half * 0.6, -11.0 + lift * 0.8, z), (half * 0.6, -11.0 + lift * 0.8, z)]
hull('hull', pts)
for i in range(7):
    z = -4.2 + i * 1.4
    box('teal', (0, -9.3 + 0.45 * abs(i - 3) ** 1.6 * 0.4, z), (3.4, 0.45, 0.5))
cyl('gold', (0, -9.6, 0), (0, -4.6, 0), 0.12, seg=6)
box('flag', (0.0, -5.4, 0.9), (0.04, 1.3, 1.8))
for s in (-1, 1):
    for i in range(1, 11):
        u = i / 11 - 0.5
        z = u * 12.0
        ball('bulb', (s * 1.95 * (1 - (2 * u) ** 6) * 1.0, -9.75 + 2.4 * (2 * u) ** 2, z), 0.09, seg=5)

# ═══════════════════════════════════════ ride: drop tower ═══════════════════════════════════════
TH = 32.0
piece('drop_tower')
cyl('deck', (0, 0, 0), (0, 0.4, 0), 5.2, seg=16)
truss((0, 0.4, 0), (0, TH, 0), 2.0, rc=0.12, rl=0.05, mat_='teal')
cyl('gold', (0, TH, 0), (0, TH + 1.4, 0), 2.0, 1.4, seg=12)
cyl('bulb', (0, TH + 0.2, 0), (0, TH + 0.35, 0), 2.05, seg=16, caps=False)
cyl('gold', (0, TH + 1.4, 0), (0, TH + 3.2, 0), 0.08, 0.02, seg=6)
for k in range(10):
    cyl('bulb', (0, 3 + k * 2.9, 0), (0, 3.08 + k * 2.9, 0), 1.45, seg=12, caps=False)
piece('drop_ring', 'drop_tower', (0, 2.2, 0))
cyl('gold', (0, -0.4, 0), (0, 0.6, 0), 2.6, seg=16)
for i in range(12):
    t = 2 * math.pi * i / 12
    x, z = 3.0 * math.cos(t), 3.0 * math.sin(t)
    R = rot_y(-t + math.pi / 2)
    box('teal', (x, -0.2, z), (0.7, 0.9, 0.7), R)
    box('horse', (x, 0.5, z), (0.6, 0.3, 0.1), R)
cyl('bulb', (0, 0.6, 0), (0, 0.7, 0), 2.65, seg=16, caps=False)

# ═══════════════════════════════════════ out ═══════════════════════════════════════
counts = {}
for (pc, m), bm in BM.items():
    if not bm.verts:
        bm.free()
        continue
    me = bpy.data.meshes.new(f'{pc}.{m}')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[m])
    ob = bpy.data.objects.new(f'{pc}.{m}', me)
    col.objects.link(ob)
    ob.parent = EMPTIES[pc]
    counts[pc] = counts.get(pc, 0) + sum(len(p.vertices) - 2 for p in me.polygons)
kw = dict(filepath=OUT, export_format='GLB', use_selection=False, export_yup=True, export_apply=True, export_normals=True,
          export_texcoords=False, export_materials='EXPORT', export_animations=False, export_cameras=False, export_lights=False)
try:
    bpy.ops.export_scene.gltf(**kw)
except TypeError:
    for k in ('export_cameras', 'export_lights'):
        kw.pop(k, None)
    bpy.ops.export_scene.gltf(**kw)
print('CAMPUS FEST OK', OUT, 'tris by piece', counts, 'total', sum(counts.values()))
