"""
The broken carousel at the centre of the ring (the dark-circus set; it replaced the gilt pavilion and spire).

A low round platform with a red-and-bone skirt, a drum of warped mirrors (three blacked out), eight
barley-twist poles and six horses: three whole, one headless, one stripped to its ribs and skull, and
one that has slid down its pole and hangs crooked. One pole is bent and empty, snapped off short.
A plain iron mast runs from the drum up into the rigging; the torn striped canopy over the horses is
built in code (src/three/show/StageCrown.tsx, lowered to y = CANOPY_Z).

Run inside Blender (MCP execute, or `blender asset-src/blender/elan-stage.blend --python scripts/blender/carousel.py`).
Writes asset-src/blender/carousel_raw.glb and asset-src/blender/bake/carousel_ao.png; then
  node scripts/blender/pack-glb.mjs asset-src/blender/carousel_raw.glb public/models/carousel.glb
  node scripts/blender/pack-glb.mjs --webp asset-src/blender/bake/carousel_ao.png public/assets/stage/carousel-ao.webp 80 1536

Z-up, metres, origin on the deck. Material names are what src/three/show/CarouselCore.tsx maps
its own materials onto: boards, paint_red, bone, brass, iron, mirror, mirror_dead, enamel, bulb, bulb_dead.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.join(os.path.dirname(bpy.data.filepath), '..', '..')
exec(open(os.path.join(ROOT, 'scripts', 'blender', 'helpers.py')).read())

random.seed(1927)
C = coll('Carousel')
for o in list(C.objects):
    bpy.data.objects.remove(o, do_unlink=True)

mat('boards', (0.2, 0.14, 0.1), 0, 0.85)
mat('paint_red', (0.42, 0.02, 0.04), 0, 0.62)
mat('bone', (0.78, 0.72, 0.62), 0, 0.7)
mat('brass', (0.36, 0.28, 0.14), 0.6, 0.55)
mat('iron', (0.05, 0.045, 0.045), 0.7, 0.6)
mat('mirror', (0.5, 0.5, 0.56), 1, 0.12)
mat('mirror_dead', (0.02, 0.02, 0.025), 0.3, 0.4)
mat('enamel', (0.82, 0.78, 0.7), 0, 0.42)
mat('bulb', (1, 0.8, 0.5), 0, 0.4, emit=(1, 0.7, 0.4))
mat('bulb_dead', (0.12, 0.1, 0.08), 0, 0.3)

PLAT_R = 4.0
PLAT_H = 0.32
POLE_R = 3.0
CANOPY_Z = 5.6  # keep in step with CAROUSEL_CANOPY in src/three/show/CarouselCore.tsx
DRUM_N = 10
DRUM_AP = 1.3
DRUM_VR = DRUM_AP / math.cos(math.pi / DRUM_N)
DRUM_TOP = 2.4

# ---- the platform: boards on top, a skirt of red and bone panels round the edge
# starts under the drum: a lathe from r = 0 collapses into a degenerate fan
lathe('plat_top', [(DRUM_AP - 0.2, PLAT_H), (PLAT_R - 0.06, PLAT_H), (PLAT_R, PLAT_H - 0.02)], 96, 'boards', C)
skirt = {'paint_red': bmesh.new(), 'bone': bmesh.new()}
PANELS = 24
for i in range(PANELS):
    bm = skirt['paint_red' if i % 2 else 'bone']
    a0, a1 = 2 * math.pi * i / PANELS, 2 * math.pi * (i + 1) / PANELS
    steps = 4
    ring = lambda r, z: [bm.verts.new((r * math.cos(a0 + (a1 - a0) * k / steps), r * math.sin(a0 + (a1 - a0) * k / steps), z)) for k in range(steps + 1)]
    lo, hi = ring(PLAT_R + 0.02, 0.0), ring(PLAT_R + 0.02, PLAT_H - 0.02)
    for k in range(steps):
        bm.faces.new((lo[k], lo[k + 1], hi[k + 1], hi[k]))
for k, bm in skirt.items():
    new_obj(f'plat_skirt_{k}', bm, k, C)
# a moulding along the top edge, and one panel kicked in
tube_bm([Vector((PLAT_R + 0.04) * Vector((math.cos(2 * math.pi * k / 96), math.sin(2 * math.pi * k / 96), 0))) + Vector((0, 0, PLAT_H - 0.02)) for k in range(97)], 0.03, 6, bm := bmesh.new())
new_obj('plat_moulding', bm, 'brass', C)

# ---- the drum: red panels between bone pilasters, warped mirrors, some blacked out
bm = bmesh.new()
bot = [bm.verts.new((DRUM_VR * math.cos(2 * math.pi * (i + 0.5) / DRUM_N), DRUM_VR * math.sin(2 * math.pi * (i + 0.5) / DRUM_N), PLAT_H)) for i in range(DRUM_N)]
top = [bm.verts.new((DRUM_VR * math.cos(2 * math.pi * (i + 0.5) / DRUM_N), DRUM_VR * math.sin(2 * math.pi * (i + 0.5) / DRUM_N), DRUM_TOP)) for i in range(DRUM_N)]
for i in range(DRUM_N):
    j = (i + 1) % DRUM_N
    bm.faces.new((bot[i], bot[j], top[j], top[i]))
new_obj('drum', bm, 'paint_red', C)
lathe('drum_cornice', smooth_profile([(DRUM_VR - 0.02, DRUM_TOP - 0.04), (DRUM_VR + 0.1, DRUM_TOP), (DRUM_VR + 0.14, DRUM_TOP + 0.08), (DRUM_VR + 0.04, DRUM_TOP + 0.14), (0.3, DRUM_TOP + 0.5), (0.16, DRUM_TOP + 0.6)], 4), 64, 'bone', C)

pil = bmesh.new()
for i in range(DRUM_N):
    a = 2 * math.pi * (i + 0.5) / DRUM_N
    tube_bm([Vector(((DRUM_VR + 0.02) * math.cos(a), (DRUM_VR + 0.02) * math.sin(a), PLAT_H + z)) for z in (0, DRUM_TOP - PLAT_H)], 0.07, 8, pil)
new_obj('drum_pilasters', pil, 'bone', C)

DEAD_MIRRORS = {1, 4, 8}
mir = {'mirror': bmesh.new(), 'mirror_dead': bmesh.new()}
frames = bmesh.new()
W, Z0, Z1 = 0.32, 0.62, 1.86
for i in range(DRUM_N):
    a = 2 * math.pi * (i + 1) / DRUM_N
    n = Vector((math.cos(a), math.sin(a), 0))
    t = Vector((-math.sin(a), math.cos(a), 0))
    # every panel hangs a little crooked and bulges like a funhouse glass
    tilt = random.uniform(-0.09, 0.09)
    bulge = random.uniform(0.03, 0.09)
    bm = mir['mirror_dead' if i in DEAD_MIRRORS else 'mirror']

    def P(u, v, out=0.0):
        cu, cv = u * math.cos(tilt) - (v - 1.2) * math.sin(tilt), u * math.sin(tilt) + (v - 1.2) * math.cos(tilt) + 1.2
        return n * (DRUM_AP + 0.015 + out) + t * cu + Vector((0, 0, cv))
    GU, GV = 6, 10
    grid = [[bm.verts.new(P(-W + 2 * W * x / GU, Z0 + (Z1 - Z0) * y / GV, bulge * math.sin(math.pi * x / GU) * math.sin(math.pi * y / GV))) for x in range(GU + 1)] for y in range(GV + 1)]
    for y in range(GV):
        for x in range(GU):
            bm.faces.new((grid[y][x], grid[y][x + 1], grid[y + 1][x + 1], grid[y + 1][x]))
    loop = [P(-W - 0.03, Z0 - 0.03, 0.02), P(W + 0.03, Z0 - 0.03, 0.02), P(W + 0.03, Z1 + 0.03, 0.02), P(-W - 0.03, Z1 + 0.03, 0.02)]
    tube_bm(loop + loop[:1], 0.036, 6, frames)
for k, bm in mir.items():
    for f in bm.faces:
        f.smooth = True
    new_obj(f'drum_{k}', bm, k, C)
new_obj('drum_frames', frames, 'brass', C)

# ---- the mast, from the drum up into the rigging
lathe('mast', [(0.14, DRUM_TOP + 0.5), (0.14, 23.5)], 16, 'iron', C)

# ---- poles: barley-twist brass from the platform to the canopy; pole 5 is bent and snapped
EMPTY_POLE = 5
poles = bmesh.new()
for i in range(8):
    a = 2 * math.pi * i / 8
    base = Vector((POLE_R * math.cos(a), POLE_R * math.sin(a), 0))
    if i == EMPTY_POLE:
        kink = Vector((math.cos(a + 0.4), math.sin(a + 0.4), 0)) * 0.35
        pts = [base + Vector((0, 0, PLAT_H)), base + Vector((0, 0, 1.6)), base + kink + Vector((0, 0, 2.6)), base + kink * 1.6 + Vector((0, 0, 3.1))]
        tube_bm(pts, 0.045, 10, poles)
        # the stub still hanging from the canopy
        tube_bm([base + Vector((0, 0, CANOPY_Z)), base + Vector((0, 0, CANOPY_Z - 0.9))], 0.045, 10, poles)
        continue
    n = int((CANOPY_Z - PLAT_H) / 0.05)
    lathe_bm([(0.045, PLAT_H + (CANOPY_Z - PLAT_H) * k / n) for k in range(n + 1)], 12, poles, (base.x, base.y, 0), radial=lambda i_, a_, r, z: r * (1 + 0.25 * math.cos(3 * a_ - z * 10)))
new_obj('poles', poles, 'brass', C)


# ---- horses: skin-modifier figures (x forward, z up; the pole runs through the saddle at x = SADDLE_X)
SADDLE_X = 0.34


def horse_nodes(head=True, bones=False):
    N = {}
    E = []

    def n(k, p, r):
        N[k] = (Vector(p), r)

    def e(*ks):
        E.extend(zip(ks, ks[1:]))
    if bones:
        n('croup', (0, 0, 1.12), .07); n('loin', (.3, 0, 1.12), .06); n('wither', (.62, 0, 1.16), .07)
    else:
        n('croup', (0, 0, 1.05), (.2, .26)); n('loin', (.3, 0, 1.02), (.23, .27)); n('wither', (.62, 0, 1.06), (.22, .3))
    n('chest', (.8, 0, 1.12), .07 if bones else (.17, .22))
    e('croup', 'loin', 'wither', 'chest')
    n('n1', (.88, 0, 1.36), .06 if bones else (.13, .17)); n('n2', (.93, 0, 1.6), .05 if bones else (.1, .14)); n('poll', (.98, 0, 1.78), .055 if bones else (.08, .1))
    e('chest', 'n1', 'n2', 'poll')
    if head:
        n('brow', (1.1, 0, 1.74), (.075, .085)); n('cheek', (1.22, 0, 1.6), (.06, .07)); n('muzzle', (1.3, 0, 1.47), (.055, .06))
        e('poll', 'brow', 'cheek', 'muzzle')
        for s in (-1, 1):
            n(f'ear{s}', (.97, .05 * s, 1.95), .022)
            e('poll', f'ear{s}')
    else:
        # the neck ends in a splintered stump
        n('stump', (1.0, 0, 1.84), (.06, .05))
        e('poll', 'stump')
    n('t0', (-.18, 0, 1.12), .05); n('t1', (-.34, 0, .98), .07); n('t2', (-.4, 0, .74), .05); n('t3', (-.36, 0, .56), .02)
    e('croup', 't0', 't1', 't2', 't3')
    lr = .5 if bones else 1
    for s in (-1, 1):
        y = .12 * s
        n(f'fa{s}', (.76, y, .9), .08 * lr); n(f'fk{s}', (1.0, y, .86), .05 * lr); n(f'fc{s}', (.92, y, .66), .04 * lr); n(f'fh{s}', (.98, y, .6), .045 * lr)
        e('chest', f'fa{s}', f'fk{s}', f'fc{s}', f'fh{s}')
        n(f'ha{s}', (-.02, y, .86), .11 * lr); n(f'hk{s}', (-.22, y, .62), .05 * lr); n(f'hc{s}', (-.36, y, .34), .04 * lr); n(f'hh{s}', (-.4, y, .27), .045 * lr)
        e('croup', f'ha{s}', f'hk{s}', f'hc{s}', f'hh{s}')
    return N, E


def skin_mesh(name, N, E):
    """Builds the skin figure and returns a plain mesh object with the modifiers applied."""
    keys = list(N)
    me = bpy.data.meshes.new(name + '_src')
    me.from_pydata([N[k][0] for k in keys], [(keys.index(a), keys.index(b)) for a, b in E], [])
    src = bpy.data.objects.new(name + '_src', me)
    C.objects.link(src)
    src.modifiers.new('skin', 'SKIN')
    for i, k in enumerate(keys):
        r = N[k][1]
        me.skin_vertices[0].data[i].radius = r if isinstance(r, tuple) else (r, r)
    me.skin_vertices[0].data[0].use_root = True
    s = src.modifiers.new('sub', 'SUBSURF')
    s.levels = s.render_levels = 1
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(src.evaluated_get(dg))
    bpy.data.objects.remove(src, do_unlink=True)
    bpy.data.meshes.remove(me)
    for p in out.polygons:
        p.use_smooth = True
    return out


def ribcage_bm(bm):
    for k in range(7):
        x = .08 + k * .1
        rz = .28 - abs(k - 3.5) * .025
        ry = .22 - abs(k - 3.5) * .02
        pts = [Vector((x, ry * math.sin(t), 1.12 - rz * (1 - math.cos(t)))) for t in [math.radians(a) for a in range(-176, 177, 16)]]
        tube_bm(pts, .014, 6, bm)
    res = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=8, radius=.08)
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation((1.12, 0, 1.68)) @ Matrix.Rotation(-.7, 4, 'Y') @ Matrix.Diagonal((1.7, .9, 1, 1)))


def saddle_bm(bm):
    res = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=1)
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation((SADDLE_X, 0, 1.3)) @ Matrix.Diagonal((.22, .25, .07, 1)))
    for f in bm.faces:
        f.smooth = True


# each horse's enamel: (body, mane) in linear-ish sRGB; painted per vertex so all six share one material
COATS = {0: ((0.82, 0.78, 0.7), (0.06, 0.04, 0.04)), 1: ((0.55, 0.72, 0.62), (0.3, 0.05, 0.06)), 2: ((0.8, 0.6, 0.6), (0.06, 0.04, 0.04)),
         3: ((0.1, 0.09, 0.1), (0.7, 0.66, 0.58)), 4: ((0.82, 0.78, 0.7), (0.82, 0.78, 0.7)), 6: ((0.62, 0.66, 0.74), (0.06, 0.04, 0.04)),
         7: ((0.82, 0.78, 0.7), (0.4, 0.05, 0.07))}
RED, BONE, HOOF, CHIP = (0.5, 0.03, 0.05), (0.85, 0.8, 0.7), (0.05, 0.035, 0.03), (0.18, 0.13, 0.1)


def paint_horse(me, coat, kind, seed):
    """Vertex paint in the horse's own coordinates (x forward, z up), before it is placed:
    body coat, a dark mane down the neck, hooves, eyes, a striped saddle blanket, and chips worn through."""
    body, mane = coat
    rnd = random.Random(seed)
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
    for v in me.vertices:
        x, y, z = v.co
        c = body
        if kind != 'bones':
            if 0.12 < x < 0.56 and 0.92 < z < 1.3:
                # the blanket under the saddle: candy stripes with a bone hem
                c = BONE if z < 0.97 else (RED if int((x - 0.12) / 0.055) % 2 else BONE)
            if 0.78 < x < 1.04 and z > 1.28 and abs(y) < 0.075 and z > 1.28 + (x - 0.78) * 1.9:
                c = mane
            if x > 1.25:
                c = tuple(k * 0.55 for k in body)  # the muzzle, darker
            if 1.08 < x < 1.2 and 1.66 < z < 1.78 and abs(y) > 0.06:
                c = (0.02, 0.02, 0.02)  # the eyes
        if z < 0.33 or (x > 0.9 and z < 0.64 and abs(y) > 0.08):
            c = HOOF
        if kind == 'bones':
            c = BONE if rnd.random() > 0.15 else CHIP
        elif rnd.random() < 0.06:
            c = CHIP  # enamel chipped to the plaster
        col.data[v.index].color = (*c, 1)
    me.color_attributes.active_color = col


# pole index -> (kind, height on the pole, extra roll/pitch in radians)
HORSES = {0: ('whole', 0.1, 0, 0), 1: ('whole', 0.45, 0, 0), 2: ('headless', 0.2, 0, 0), 3: ('whole', 0.5, 0, 0),
          4: ('bones', 0.25, 0, 0), 6: ('whole', -0.12, 0.22, -0.42), 7: ('whole', 0.35, 0, 0)}
meshes = {'whole': horse_nodes(), 'headless': horse_nodes(head=False), 'bones': horse_nodes(bones=True)}
for i, (kind, h, roll, pitch) in HORSES.items():
    a = 2 * math.pi * i / 8
    # facing the direction of travel (anticlockwise seen from above)
    M = (Matrix.Translation((POLE_R * math.cos(a), POLE_R * math.sin(a), PLAT_H - 0.2 + h)) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z')
         @ Matrix.Rotation(roll, 4, 'X') @ Matrix.Rotation(pitch, 4, 'Y') @ Matrix.Translation((-SADDLE_X, 0, 0)))
    hm = skin_mesh(f'horse_{i}', *meshes[kind])
    paint_horse(hm, COATS[i], kind, i)
    body = bpy.data.objects.new(f'horse_{i}', hm)
    C.objects.link(body)
    body.data.materials.append(bpy.data.materials['enamel'])
    body.data.transform(M)
    bm = bmesh.new()
    if kind == 'bones':
        ribcage_bm(bm)
        mname = 'bone'
    else:
        saddle_bm(bm)
        mname = 'paint_red'
    bm.transform(M)
    new_obj(f'horse_{i}_trim', bm, mname, C)

# ---- bulbs round the platform and the drum's cornice; a few are dead
lit, dead = bmesh.new(), bmesh.new()
for i in range(32):
    a = 2 * math.pi * (i + 0.25) / 32
    sphere_bm((PLAT_R * 1.012 * math.cos(a), PLAT_R * 1.012 * math.sin(a), 0.16), 0.045, dead if i in (3, 4, 17, 26) else lit, 10, 6)
for i in range(20):
    a = 2 * math.pi * (i + 0.5) / 20
    sphere_bm(((DRUM_VR + 0.16) * math.cos(a), (DRUM_VR + 0.16) * math.sin(a), DRUM_TOP + 0.04), 0.04, dead if i in (6, 13) else lit, 10, 6)
new_obj('bulbs', lit, 'bulb', C)
new_obj('bulbs_dead', dead, 'bulb_dead', C)

# ---- one mesh, one UV atlas, AO baked over a stand-in deck
for o in C.objects:
    o.data.validate()
parts = [o for o in C.objects if o.type == 'MESH']
for o in parts:
    if 'Col' not in o.data.color_attributes:
        ca = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
        for d in ca.data:
            d.color = (1, 1, 1, 1)
        o.data.color_attributes.active_color = ca
    o.hide_set(False)
    o.hide_viewport = False
with bpy.context.temp_override(active_object=parts[0], object=parts[0], selected_objects=parts, selected_editable_objects=parts):
    bpy.ops.object.join()
core = parts[0]
core.name = core.data.name = 'carousel_core'
bpy.context.view_layer.objects.active = core
core.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0001)
bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False)
bpy.ops.mesh.dissolve_degenerate(threshold=0.0001)
bpy.ops.mesh.normals_make_consistent(inside=False)
# collinear slivers where a frame tube turns a corner: zero area, nothing to see
ebm = bmesh.from_edit_mesh(core.data)
bmesh.ops.delete(ebm, geom=[f for f in ebm.faces if f.calc_area() < 1e-8], context='FACES_ONLY')
bmesh.update_edit_mesh(core.data)
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004, area_weight=0.0, scale_to_bounds=True)
# averaging and concave packing need a UV editor: borrow the 3D view for a moment (with a window only;
# headless runs keep smart_project's own packing)
win = bpy.context.window or (bpy.context.window_manager.windows[0] if bpy.context.window_manager.windows else None)
area = win and next((a for a in win.screen.areas if a.type == 'VIEW_3D'), None)
if area:
    was = area.ui_type
    area.ui_type = 'UV'
    try:
        with bpy.context.temp_override(window=win, area=area, region=next(r for r in area.regions if r.type == 'WINDOW')):
            bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.average_islands_scale()
            bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=0.002, shape_method='CONCAVE')
    except RuntimeError as err:
        print('uv packing skipped:', err)
    finally:
        area.ui_type = was
bpy.ops.object.mode_set(mode='OBJECT')

if os.environ.get('CAROUSEL_SKIP_BAKE') != '1':
    deck = bpy.data.objects.get('deck_occluder')
    if not deck:
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=11, fill_type='NGON', location=(0, 0, 0))
        deck = bpy.context.active_object
        deck.name = 'deck_occluder'
    deck.hide_render = False
    old = bpy.data.images.get('carousel_core_ao')
    if old:
        bpy.data.images.remove(old)
    bake_ao(core, 2048, os.path.join(ROOT, 'asset-src', 'blender', 'bake', 'carousel_ao.png'), samples=64, distance=0.8)
    deck.hide_render = True

    bpy.ops.object.select_all(action='DESELECT')
    core.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'asset-src', 'blender', 'carousel_raw.glb'), export_format='GLB', use_selection=True,
                              export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
                              export_materials='EXPORT', export_image_format='NONE', export_animations=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False)
print('carousel', sum(len(p.vertices) - 2 for p in core.data.polygons), 'tris', [m.name for m in core.data.materials])
