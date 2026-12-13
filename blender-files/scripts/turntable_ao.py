"""
Bakes ambient occlusion for the ring's floor and the earth bank below its curb into one top-down map,
public/assets/stage/turntable-ao.webp after scripts/blender/pack-glb.mjs --webp.

The ring itself is built in code (src/three/show/Turntable.tsx); this rebuilds just enough of it here, with the
same radii, to cast the right contact shadows: the curb, the performers' tubs, the rope posts, the footlights,
and the broken carousel (scripts/blender/carousel.py, already in the file).

Mapping (shared with Turntable.tsx `planarUv`): Blender X = three x, Blender Y = -three z, and
u = X / SPAN + 0.5, v = Y / SPAN + 0.5. Every surface baked here sits in its own band of radii, so
the four never overlap in the map.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.join(os.path.dirname(bpy.data.filepath), '..', '..')
exec(open(os.path.join(ROOT, 'scripts', 'blender', 'helpers.py')).read())

# keep in sync with Turntable.tsx / state.ts
R1, R2, R3, R4 = 11.0, 12.4, 13.8, 15.2
STEP = 0.8
# the earth bank from the foot of the curb down to the arena floor (BANK in Turntable.tsx)
BANK = ((R1 + 0.02, -0.58), (R4 + 0.4, -3 * STEP))
POSTS = 12


def bank_z(r):
    (r0, z0), (r1, z1) = BANK
    return z0 + (z1 - z0) * (r - r0) / (r1 - r0)
PERFORMER_R = 6.6
SPAN = 2 * (R4 + 0.3)

C = coll('TurntableAO')
for o in list(C.objects):
    bpy.data.objects.remove(o, do_unlink=True)
mat('ao_target', (0.5, 0.5, 0.5))
mat('ao_block', (0.5, 0.5, 0.5))


def ring_surface(name, r0, r1, z, segs=256, rings=12):
    """`z` is a height or a function of the radius."""
    bm = bmesh.new()
    rows = []
    for k in range(rings + 1):
        r = r0 + (r1 - r0) * k / rings
        zz = z(r) if callable(z) else z
        rows.append([bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), zz)) for i in range(segs)])
    for a, b in zip(rows, rows[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            # wound to face up
            bm.faces.new((a[i], b[i], b[j], a[j]))
    return new_obj(name, bm, 'ao_target', C)


def disc_surface(name, r, z, segs=256, rings=40):
    bm = bmesh.new()
    c = bm.verts.new((0, 0, z))
    rows = []
    for k in range(1, rings + 1):
        rr = r * k / rings
        rows.append([bm.verts.new((rr * math.cos(2 * math.pi * i / segs), rr * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)])
    for i in range(segs):
        bm.faces.new((c, rows[0][i], rows[0][(i + 1) % segs]))
    for a, b in zip(rows, rows[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], b[i], b[j], a[j]))
    return new_obj(name, bm, 'ao_target', C)


# the surfaces that receive the bake
targets = [
    disc_surface('deck', R1, 0.0),
    # starts exactly at the curb's radius, so the two surfaces never share texels
    ring_surface('bank', BANK[0][0], BANK[1][0], bank_z, rings=24),
]

# what stands on and around them
blocks = bmesh.new()
# the ring curb, with its rounded top
lathe_bm([(R1 + 0.02, -0.6), (R1 + 0.02, -0.3), (R1 + 0.12, -0.18), (R1 + 0.14, -0.06), (R1 + 0.1, 0.01), (R1 - 0.3, 0.03)], 192, blocks)
# the performers' tubs
for i in range(4):
    a = i * math.pi / 2
    off = (math.sin(a) * PERFORMER_R, -math.cos(a) * PERFORMER_R, 0)
    lathe_bm(smooth_profile([(1.84, 0), (1.86, 0.05), (1.8, 0.12), (1.84, 0.15), (1.78, 0.18), (0.01, 0.17)], 4), 64, blocks, off)
# rope posts on the bank
for i in range(POSTS):
    a = 2 * math.pi * i / POSTS
    r = R2 - 0.42
    lathe_bm(smooth_profile([(0.12, 0), (0.1, 0.08), (0.05, 0.14), (0.05, 0.96), (0.09, 1.02), (0.04, 1.08)], 3), 10, blocks, (math.sin(a) * r, -math.cos(a) * r, bank_z(r)))
# footlights round the foot of the bank
for i in range(24):
    a = 2 * math.pi * i / 24
    sphere_bm((math.sin(a) * (R4 + 0.2), -math.cos(a) * (R4 + 0.2), -3 * STEP + 0.05), 0.17, blocks, 10, 6)
new_obj('ao_blocks', blocks, 'ao_block', C)

# planar UVs shared by all four targets
for o in targets:
    me = o.data
    uv = me.uv_layers.new(name='UVMap')
    for loop in me.loops:
        co = me.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (co.x / SPAN + 0.5, co.y / SPAN + 0.5)

core = bpy.data.objects.get('carousel_core')
if core:
    core.hide_set(False)
    core.hide_render = False
occ = bpy.data.objects.get('deck_occluder')
if occ:
    occ.hide_render = True
for name in [o.name for o in bpy.data.collections['Audience'].objects] if 'Audience' in bpy.data.collections else []:
    bpy.data.objects[name].hide_render = True

sc.render.engine = 'CYCLES'
sc.cycles.samples = 128
sc.cycles.device = 'CPU'
sc.world = sc.world or bpy.data.worlds.new('World')
sc.world.light_settings.distance = 1.6
img = bpy.data.images.get('turntable_ao') or bpy.data.images.new('turntable_ao', 2048, 2048, alpha=False)
img.generated_color = (1, 1, 1, 1)
img.source = 'GENERATED'
m = bpy.data.materials['ao_target']
node = m.node_tree.nodes.new('ShaderNodeTexImage')
node.image = img
m.node_tree.nodes.active = node
# one surface at a time into the shared map: only the first bake clears it
for k, o in enumerate(targets):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', margin=4, use_clear=k == 0)
out = os.path.join(ROOT, 'asset-src', 'blender', 'bake', 'turntable_ao.png')
img.filepath_raw = out
img.file_format = 'PNG'
img.save()
m.node_tree.nodes.remove(node)
if core:
    core.hide_set(True)
print('baked', out)
