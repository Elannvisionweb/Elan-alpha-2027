"""Export the road props from the user's 'tent send.blend' as one GLB for the landing.

Run: blender -b "tent send.blend" --factory-startup -P scripts/blender/midway-export.py -- <out.glb>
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
