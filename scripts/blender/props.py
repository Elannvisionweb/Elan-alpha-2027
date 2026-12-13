"""
The midway on the cross-aisle landing (r = LANDING_R in src/three/show/layout.ts): the sideshow the visitor
walks through on the way down to the ring. A ticket booth with a cracked window, a popcorn cart, a
high-striker with its bell, a cage wagon with bent bars, a knife-thrower's wheel and a stack of crates
stencilled DO NOT FEED. Standard-tier props (about 1-3k triangles each), real-world sizes.

They never move, so they are built in place (three.js coordinates converted below), joined into one mesh
with one AO atlas, and drawn with one draw call per material by src/three/show/Midway.tsx.

Run inside Blender (MCP execute, or `blender asset-src/blender/elan-stage.blend --python scripts/blender/props.py`).
Writes asset-src/blender/props_raw.glb and asset-src/blender/bake/props_ao.png; then
  node scripts/blender/pack-glb.mjs asset-src/blender/props_raw.glb public/models/props.glb
  node scripts/blender/pack-glb.mjs --webp asset-src/blender/bake/props_ao.png public/assets/stage/props-ao.webp 80 1536

Material names (shared with the carousel): boards, paint_red, bone, brass, iron, glass.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.join(os.path.dirname(bpy.data.filepath), '..', '..')
exec(open(os.path.join(ROOT, 'scripts', 'blender', 'helpers.py')).read())

random.seed(54)
C = coll('Midway')
for o in list(C.objects):
    bpy.data.objects.remove(o, do_unlink=True)

mat('boards', (0.2, 0.14, 0.1), 0, 0.85)
mat('paint_red', (0.42, 0.02, 0.04), 0, 0.62)
mat('bone', (0.78, 0.72, 0.62), 0, 0.7)
mat('brass', (0.36, 0.28, 0.14), 0.6, 0.55)
mat('iron', (0.05, 0.045, 0.045), 0.7, 0.6)
mat('glass', (0.1, 0.12, 0.14), 0, 0.08)

LANDING_R = 54.0
RAKE_Y = (LANDING_R - 16) * 0.2  # rakeY() in src/three/show/state.ts

# per-material bmeshes for the prop being built; flushed into objects by place()
parts = {}


def bm_for(m):
    return parts.setdefault(m, bmesh.new())


def box(m, c, s, rot=0.0):
    """An axis box centred at c with size s, turned `rot` about Z."""
    bm = bm_for(m)
    res = bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Diagonal((*s, 1)))


def cyl(m, a, b, r, seg=12, r2=None):
    """A capped cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bm_for(m)
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())


def ball(m, c, r, seg=12, rings=8, scale=(1, 1, 1)):
    bm = bm_for(m)
    res = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation(c) @ Matrix.Diagonal((*scale, 1)))


def wheel(c, r, axis='X', spokes=8):
    """A cart wheel: iron tyre, wooden spokes and hub. The axis is X or Y."""
    c = Vector(c)
    rot = Matrix.Rotation(math.pi / 2, 4, 'Y' if axis == 'X' else 'X')
    bm = bm_for('iron')
    res = bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=r, radius2=r, depth=0.07)
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation(c) @ rot)
    res = bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=r - 0.04, radius2=r - 0.04, depth=0.07)
    bmesh.ops.reverse_faces(bm, faces=list({f for v in res['verts'] for f in v.link_faces}))
    bmesh.ops.transform(bm, verts=res['verts'], matrix=Matrix.Translation(c) @ rot)
    ax = Vector((1, 0, 0)) if axis == 'X' else Vector((0, 1, 0))
    cyl('boards', c - ax * 0.06, c + ax * 0.06, 0.07, 10)
    up = Vector((0, 0, 1))
    side = ax.cross(up)
    for k in range(spokes):
        t = 2 * math.pi * k / spokes
        d = up * math.cos(t) + side * math.sin(t)
        cyl('boards', c + d * 0.06, c + d * (r - 0.03), 0.018, 6)


def text(m, s, c, size, rot_x=math.pi / 2, rot_z=0.0, depth=0.004):
    """Stencilled lettering as real geometry, standing in the XZ plane and facing -Y by default."""
    cu = bpy.data.curves.new('txt', 'FONT')
    cu.body = s
    cu.size = size
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.extrude = depth
    ob = bpy.data.objects.new('txt', cu)
    C.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.curves.remove(cu)
    me.transform(Matrix.Translation(c) @ Matrix.Rotation(rot_z, 4, 'Z') @ Matrix.Rotation(rot_x, 4, 'X'))
    bm = bm_for(m)
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def place(name, angle, r=LANDING_R, face=None):
    """Flush the prop's parts into objects, standing at `angle` round the landing (three.js: x = r sin a, z = r cos a),
    turned to face back up the aisle (towards the visitor walking in) unless `face` gives a yaw."""
    x3, z3 = r * math.sin(angle), r * math.cos(angle)
    # three (x, y, z) -> Blender (x, -z, y)
    pos = Vector((x3, -z3, RAKE_Y))
    # local -Y is the prop's front; aim it at the aisle, a little uphill of the prop
    target = Vector((0, -(LANDING_R + 8), RAKE_Y))
    d = (target - pos)
    yaw = math.atan2(d.y, d.x) + math.pi / 2 if face is None else face
    M = Matrix.Translation(pos) @ Matrix.Rotation(yaw, 4, 'Z')
    for m, bm in list(parts.items()):
        bm.transform(M)
        for f in bm.faces:
            f.smooth = False
        new_obj(f'{name}_{m}', bm, m, C)
    parts.clear()


# ---------------------------------------------------------------- ticket booth
box('paint_red', (0, 0, 0.5), (1.6, 1.3, 1.0))
box('bone', (0, 0, 1.02), (1.66, 1.36, 0.08))
box('bone', (0, -0.7, 1.08), (1.5, 0.22, 0.04))  # the counter
# the cabin: back and sides solid, a window in front
box('boards', (0, 0.6, 1.6), (1.5, 0.08, 1.1))
for s in (-1, 1):
    box('boards', (s * 0.71, 0, 1.6), (0.08, 1.2, 1.1))
box('boards', (0, -0.6, 1.18), (1.5, 0.08, 0.28))
box('boards', (0, -0.6, 2.08), (1.5, 0.08, 0.16))
for s in (-1, 1):
    box('boards', (s * 0.64, -0.6, 1.6), (0.22, 0.08, 0.7))
# cracked glass: two panes knocked out of true, a star of cracks across them
box('glass', (-0.25, -0.6, 1.66), (0.52, 0.012, 0.66), 0.03)
box('glass', (0.27, -0.6, 1.62), (0.5, 0.012, 0.62), -0.05)
hit = Vector((0.12, -0.615, 1.78))
for k in range(7):
    t = 2 * math.pi * k / 7 + random.uniform(-0.2, 0.2)
    L = random.uniform(0.18, 0.4)
    cyl('iron', hit, hit + Vector((math.cos(t) * L, 0, math.sin(t) * L * 0.9)), 0.004, 4)
# a peaked roof and a ball finial
bm = bm_for('paint_red')
v = [bm.verts.new(p) for p in [(-0.9, -0.75, 2.16), (0.9, -0.75, 2.16), (0.9, 0.75, 2.16), (-0.9, 0.75, 2.16), (0, 0, 2.75)]]
for f in [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (3, 2, 1, 0)]:
    bm.faces.new([v[i] for i in f])
ball('bone', (0, 0, 2.82), 0.08)
# the sign over the window
box('bone', (0, -0.68, 2.32), (1.3, 0.05, 0.3), 0.04)
text('paint_red', 'TICKETS', (0, -0.71, 2.32), 0.24, rot_z=0.04)
place('booth', -0.12)

# ---------------------------------------------------------------- popcorn cart
box('paint_red', (0, 0, 0.75), (1.1, 0.7, 0.62))
box('bone', (0, 0, 1.08), (1.16, 0.76, 0.05))
for s in (-1, 1):
    wheel((s * 0.62, 0.0, 0.42), 0.4, 'X', 10)
cyl('iron', (0.55, 0.36, 0.95), (0.95, 0.75, 0.78), 0.02, 6)  # the handle
cyl('iron', (-0.55, -0.1, 0.44), (-0.55, -0.1, 0.0), 0.025, 6)  # a prop leg
# the glass case, its brass edges, and stale popcorn heaped inside
box('glass', (0, 0, 1.42), (0.9, 0.56, 0.62))
for sx in (-1, 1):
    for sy in (-1, 1):
        cyl('brass', (sx * 0.45, sy * 0.28, 1.1), (sx * 0.45, sy * 0.28, 1.74), 0.018, 6)
for k in range(46):
    ball('bone', (random.uniform(-0.38, 0.38), random.uniform(-0.22, 0.22), 1.14 + random.uniform(0, 0.22) * (1 - abs(random.uniform(-1, 1)))), random.uniform(0.035, 0.06), 6, 4)
# a striped canopy on four rods
for sx in (-1, 1):
    for sy in (-1, 1):
        cyl('iron', (sx * 0.45, sy * 0.28, 1.74), (sx * 0.5, sy * 0.32, 2.2), 0.014, 5)
for k in range(8):
    a0, a1 = 2 * math.pi * k / 8, 2 * math.pi * (k + 1) / 8
    bm = bm_for('paint_red' if k % 2 else 'bone')
    p = [bm.verts.new((0, 0, 2.48)), bm.verts.new((0.75 * math.cos(a0), 0.55 * math.sin(a0), 2.18)), bm.verts.new((0.75 * math.cos(a1), 0.55 * math.sin(a1), 2.18))]
    bm.faces.new(p)
box('bone', (0, -0.36, 0.76), (0.86, 0.02, 0.26))
text('paint_red', 'POPCORN', (0, -0.375, 0.76), 0.18)
place('popcorn', 0.17)

# ---------------------------------------------------------------- high-striker
box('paint_red', (0, 0, 0.12), (1.1, 1.1, 0.24))
box('iron', (0, -0.15, 0.27), (0.5, 0.4, 0.06))  # the strike plate
box('bone', (0, 0.35, 2.5), (0.38, 0.1, 4.6))  # the board
box('boards', (0, 0.42, 2.5), (0.46, 0.06, 4.7))
for k in range(10):
    box('paint_red', (0, 0.29, 0.6 + k * 0.42), (0.3 if k % 2 else 0.2, 0.012, 0.05))
cyl('iron', (0, 0.24, 0.3), (0, 0.24, 4.62), 0.012, 6)  # the guide wire
cyl('bone', (0, 0.24, 1.9), (0, 0.24, 2.06), 0.07, 10)  # the puck, stuck halfway up
# the bell, cracked, and its crown
bm = bm_for('brass')
res = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=0.22)
bmesh.ops.delete(bm, geom=[v for v in res['verts'] if v.co.z < -0.01], context='VERTS')
bmesh.ops.transform(bm, verts=[v for v in bm.verts if v.co.length < 0.3], matrix=Matrix.Translation((0, 0.24, 4.7)) @ Matrix.Rotation(math.pi, 4, 'X'))
box('paint_red', (0, 0.3, 5.15), (0.9, 0.08, 0.36), -0.05)
text('bone', 'STRENGTH', (0, 0.255, 5.15), 0.17, rot_z=-0.05)
# the mallet, leaning against the base
cyl('boards', (0.45, -0.55, 0.0), (0.62, -0.2, 1.05), 0.025, 6)
cyl('boards', (0.38, -0.66, -0.02), (0.54, -0.48, 0.1), 0.09, 10)
place('striker', 0.25)

# ---------------------------------------------------------------- cage wagon
box('boards', (0, 0, 0.72), (3.0, 1.6, 0.16))
box('paint_red', (0, 0, 2.58), (3.1, 1.7, 0.14))
box('bone', (0, 0, 2.68), (3.16, 1.76, 0.06))
for sx in (-1, 1):
    for sy in (-1, 1):
        box('paint_red', (sx * 1.46, sy * 0.76, 1.65), (0.1, 0.1, 1.86))
        wheel((sx * 1.0, sy * 0.86, 0.58), 0.56, 'Y', 10)
# bars all round; two bowed outwards as if something pushed them apart
BENT = {(-1, 7), (-1, 8)}
for sy in (-1, 1):
    for k in range(19):
        x = -1.35 + k * 0.15
        bow = 0.32 if (sy, k) in BENT else 0.0
        pts = [Vector((x, sy * 0.76, 0.8)), Vector((x, sy * (0.76 + bow), 1.65)), Vector((x, sy * 0.76, 2.5))]
        tube_bm(pts if bow else [pts[0], pts[2]], 0.016, 6, bm_for('iron'))
for sx in (-1, 1):
    for k in range(9):
        y = -0.6 + k * 0.15
        cyl('iron', (sx * 1.46, y, 0.8), (sx * 1.46, y, 2.5), 0.016, 6)
# straw on the floor, and the hitch pole
for k in range(30):
    cyl('bone', (random.uniform(-1.3, 1.3), random.uniform(-0.6, 0.6), 0.81), (random.uniform(-1.3, 1.3), random.uniform(-0.6, 0.6), 0.81), 0.008, 4)
cyl('boards', (1.5, 0, 0.6), (2.6, 0, 0.1), 0.05, 8)
place('cage', -0.22)

# ---------------------------------------------------------------- knife-thrower's wheel
SEG = 12
for k in range(SEG):
    a0, a1 = 2 * math.pi * k / SEG, 2 * math.pi * (k + 1) / SEG
    bm = bm_for('paint_red' if k % 2 else 'bone')
    cz = 1.45
    pts = [(0, 0)] + [(1.1 * math.cos(a0 + (a1 - a0) * t / 4), 1.1 * math.sin(a0 + (a1 - a0) * t / 4)) for t in range(5)]
    front = [bm.verts.new((x, -0.04, cz + z)) for x, z in pts]
    back = [bm.verts.new((x, 0.04, cz + z)) for x, z in pts]
    bm.faces.new(front[::-1])
    bm.faces.new(back)
    for i in range(1, len(pts) - 1):
        bm.faces.new((front[i], front[i + 1], back[i + 1], back[i]))
for m in ('paint_red', 'bone'):
    bmesh.ops.recalc_face_normals(bm_for(m), faces=bm_for(m).faces[:])
# the rim, the A-frame stand and the straps
lathe_bm([(1.13, -0.06), (1.13, 0.06)], 48, bm_for('iron'))
bmesh.ops.transform(bm_for('iron'), verts=bm_for('iron').verts[-96:], matrix=Matrix.Translation((0, 0, 1.45)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
for s in (-1, 1):
    cyl('boards', (s * 0.75, 0.45, 0.0), (0, 0.12, 1.45), 0.05, 8)
    box('iron', (s * 0.3, -0.05, 1.95), (0.1, 0.03, 0.06))
    box('iron', (s * 0.25, -0.05, 0.95), (0.1, 0.03, 0.06))
cyl('boards', (0, 0.06, 1.45), (0, 0.5, 1.45), 0.06, 10)
# knives round where someone stood
for (x, z, t) in [(-0.42, 1.95, 0.4), (0.42, 1.95, -0.4), (-0.55, 1.3, 0.2), (0.55, 1.3, -0.2), (-0.3, 0.75, 0.1), (0.3, 0.75, -0.1), (0.0, 2.25, 0.0)]:
    base = Vector((x, -0.05, z))
    out = Vector((math.sin(t) * 0.1, -0.22, 0.05))
    cyl('iron', base, base + out * 0.55, 0.012, 4, r2=0.004)
    cyl('bone', base + out * 0.55, base + out, 0.018, 6)
place('knifewheel', 0.34)

# ---------------------------------------------------------------- crates: DO NOT FEED
CRATES = [((0, 0, 0.4), 0.8, 0.05), ((0.86, 0.1, 0.4), 0.8, -0.12), ((0.4, 0.05, 1.2), 0.8, 0.18), ((-0.75, 0.3, 0.3), 0.6, 0.3)]
for (c, s, rot) in CRATES:
    c = Vector(c)
    box('boards', c, (s, s, s), rot)
    # slats and corner battens
    for dz in (-0.3, 0, 0.3):
        box('boards', c + Vector((0, 0, dz * s / 0.8)), (s + 0.03, s + 0.03, 0.06), rot)
    fwd = Vector((math.sin(rot), -math.cos(rot), 0))
    text('paint_red', 'DO NOT\nFEED', c + fwd * (s / 2 + 0.018), 0.13 * s / 0.8, rot_z=rot)
place('crates', -0.31)

# ---- one mesh, one AO atlas
parts_objs = [o for o in C.objects if o.type == 'MESH']
for o in parts_objs:
    o.hide_set(False)
    o.hide_viewport = False
    o.data.validate()
with bpy.context.temp_override(active_object=parts_objs[0], object=parts_objs[0], selected_objects=parts_objs, selected_editable_objects=parts_objs):
    bpy.ops.object.join()
mid = parts_objs[0]
mid.name = mid.data.name = 'midway'
bpy.context.view_layer.objects.active = mid
mid.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0001)
bpy.ops.mesh.delete_loose(use_verts=True, use_edges=True, use_faces=False)
bpy.ops.mesh.dissolve_degenerate(threshold=0.0001)
bpy.ops.mesh.normals_make_consistent(inside=False)
ebm = bmesh.from_edit_mesh(mid.data)
bmesh.ops.delete(ebm, geom=[f for f in ebm.faces if f.calc_area() < 1e-8], context='FACES_ONLY')
bmesh.update_edit_mesh(mid.data)
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004, area_weight=0.0, scale_to_bounds=True)
bpy.ops.object.mode_set(mode='OBJECT')

if os.environ.get('PROPS_SKIP_BAKE') != '1':
    # the landing itself, as an occluder for the contact shadows
    floor = bpy.data.objects.get('landing_occluder')
    if not floor:
        bm = bmesh.new()
        lathe_bm([(LANDING_R - 3.4, RAKE_Y), (LANDING_R + 3.4, RAKE_Y)], 128, bm)
        floor = new_obj('landing_occluder', bm, 'boards', coll('MidwayAO'))
    floor.hide_render = False
    bake_ao(mid, 2048, os.path.join(ROOT, 'asset-src', 'blender', 'bake', 'props_ao.png'), samples=48, distance=0.6)
    floor.hide_render = True
    bpy.ops.object.select_all(action='DESELECT')
    mid.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'asset-src', 'blender', 'props_raw.glb'), export_format='GLB', use_selection=True,
                              export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
                              export_materials='EXPORT', export_image_format='NONE', export_animations=False)
print('midway', sum(len(p.vertices) - 2 for p in mid.data.polygons), 'tris', [m.name for m in mid.data.materials], tuple(round(d, 1) for d in mid.dimensions))
