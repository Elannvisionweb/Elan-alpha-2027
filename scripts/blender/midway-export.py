"""Export the road props from the user's 'tent send.blend' as one GLB for the landing.

Run: blender -b "tent send.blend" --factory-startup -P scripts/blender/midway-export.py -- <raw.glb>
then: node scripts/blender/midway-pack.mjs <raw.glb> asset-src/backup-pre-ground/midway.glb public/models/midway.glb
The .blend is laid out in the site's own world (tent radius 80, door on Blender -Y = three +Z), so
everything keeps its place. Props are joined into a few objects: the static set, and the rides that
turn (carousel, swing ride, teacups), each with its origin on its own axis so the site can spin it.
"""
import bpy, sys

out = sys.argv[sys.argv.index('--') + 1]
S = bpy.context.scene
SKIP = {'Tent outside', 'Tent inside'}

def in_road(o):
    p = o.matrix_world.translation
    return -90 < p.x < 90 and -300 < p.y < -70

meshes = [o for o in S.objects if o.type == 'MESH' and in_road(o)
          and not any(c.name in SKIP for c in o.users_collection) and not o.name.startswith('Plane')]

# Settle every prop onto the site's flat ground. In the .blend the kit props stand on the kit's ground mounds
# (SM_Env_Ground*, up to ~2.4 m high) and many hover 0.3-0.9 m above even those, but the site hides the
# mounds and draws its own flat dirt at GROUND_Y, so wagons, crates and poles floated. Each prefab (an
# object with all its parts: a wagon with its wheels, a ride with its seats) moves as one: a standing prop
# drops until its lowest point meets the ground; something hung (flags, a sign up a pole) drops as much as
# the standing props around it, so a string of flags stays on its poles.
SITE_Z = 12.8  # three's GROUND_Y (src/three/show/state.ts); the .blend's z is three's y
from mathutils import Vector
mesh_set = set(meshes)
def is_ground(o): return o.name.startswith('SM_Env_Ground') or o.name.startswith('SM_Env_Road')
def unit_of(o):
    # the topmost ancestor that still is one prop (its parts span less than 40 m)
    best, p = o, o.parent
    while p is not None:
        kids = [c for c in p.children_recursive if c in mesh_set]
        if kids:
            xs = [c.matrix_world.translation.x for c in kids]; ys = [c.matrix_world.translation.y for c in kids]
            if max(xs) - min(xs) > 40 or max(ys) - min(ys) > 40: break
        best, p = p, p.parent
    return best
units = {}
for o in meshes:
    if is_ground(o): continue
    units.setdefault(unit_of(o).name, []).append(o)
info = {}
for k, objs in units.items():
    lo, foot = 1e9, None
    for o in objs:
        mw = o.matrix_world
        for v in o.data.vertices:
            w = mw @ v.co
            if w.z < lo: lo, foot = w.z, w
    if foot is not None: info[k] = (lo, foot)
drop = {}
for k, (lo, foot) in info.items():
    if -0.5 < lo - SITE_Z < 1.6: drop[k] = max(0.0, lo - SITE_Z)
for k, (lo, foot) in info.items():
    if k in drop: continue
    near = [drop[j] for j, (l2, f2) in info.items() if j in drop and (f2.xy - foot.xy).length < 6]
    drop[k] = sum(near) / len(near) if near else 0.0
roots = set()
for k, objs in units.items():
    d = drop.get(k, 0.0)
    if d < 0.01: continue
    for o in objs:  # move each part in world space; parents are cleared below, so nothing moves twice
        mw = o.matrix_world.copy(); mw.translation.z -= d
        o['_mw'] = [list(r) for r in mw]
for o in meshes:
    mw = o.matrix_world.copy()
    o.parent = None
    if '_mw' in o:
        from mathutils import Matrix
        mw = Matrix(o['_mw']); del o['_mw']
    o.matrix_world = mw
bpy.context.view_layer.update()
moved = sorted(((round(d, 2), k[:40]) for k, d in drop.items() if d > 0.01), reverse=True)
print('prefabs', len(units), 'settled', len(moved), 'largest drops', moved[:8])

RIDE_C = {}  # blender xy of each ride's axis, read before anything is joined
for o in meshes:
    n = o.name
    if 'Merry_Go_Round_01_Rotate_01_Poly' in n: RIDE_C['carousel'] = o.matrix_world.translation.copy()
    if 'Swinging_Chairs_01_Rotate' in n: RIDE_C['swing'] = o.matrix_world.translation.copy()
    if n.startswith('SM_Prop_Teacup_Ride_01_Poly'): RIDE_C['teacups'] = o.matrix_world.translation.copy()
FENCE_R = {'swing': 17.0, 'teacups': 13.0, 'carousel': 12.0}

def group_of(o):
    n = o.name
    if 'Merry_Go_Round_01_Rotate' in n or 'Merry_Go_Round_01_Arm' in n: return 'carousel'
    if 'Swinging_Rotate' in n or 'Swinging_Chairs_01_Rotate' in n or 'Swinging_Chairs_01_Chair' in n: return 'swing'
    if 'Teacup_Ride_01_Teacup' in n or 'Teacup_Ride_01_Platform_' in n: return 'teacups'
    if 'Merry_Go_Round' in n: return 'carousel_base'
    if 'Swinging_Chairs' in n: return 'swing_base'
    if 'Teacup_Ride' in n: return 'teacups_base'
    if n.startswith('SM_Env_Ground'): return 'ground'
    # a ride's ring of barricades goes with it
    if 'Barricade' in n:
        p = o.matrix_world.translation
        for r, c in RIDE_C.items():
            if (p.xy - c.xy).length < FENCE_R[r]: return r + '_base'
    return 'static'

groups = {}
for o in meshes: groups.setdefault(group_of(o), []).append(o)
print('groups', {k: len(v) for k, v in groups.items()})

def pivot(name_part, fallback):
    for o in meshes:
        if name_part in o.name: return o.matrix_world.translation.copy()
    return fallback

def flatten(objs, name, piv):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    S.cursor.location = piv
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    return ob

# pivots first: joining removes the objects they are read from
PIV = dict(RIDE_C)
for r in list(RIDE_C): PIV[r + '_base'] = RIDE_C[r]
kept = []
for g, objs in groups.items():
    p = PIV[g] if g in PIV else (0, 0, 0)
    ob = flatten(objs, g, p)
    print('built', g, tuple(round(v, 2) for v in ob.location), len(ob.data.polygons))
    kept.append(ob)

for o in list(S.objects):
    if o not in kept: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.outliner.orphans_purge(do_recursive=True)
for ob in kept: ob.select_set(True)
print('materials', sorted({s.material.name for ob in kept for s in ob.material_slots if s.material}))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True,
                          export_apply=True, export_image_format='AUTO', export_lights=False, export_cameras=False)
