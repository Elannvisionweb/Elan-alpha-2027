"""
Exports every part of elan-world.blend back out as its own .glb, ready to go back into the website.

In Blender: Scripting tab > Open this file > Run Script (or from a terminal):
    blender -b elan-world.blend -P export_parts.py -- <out folder>

One .glb per collection under "01 Outside" and "02 Inside" (e.g. "Pronite stage.glb", "Giant wheel.glb"), in the
site's own coordinates, with materials and textures, plus changes.json listing what was edited since the file was
built (objects added, removed or moved). Hidden objects are exported too, so nothing silently goes missing.
"""
import bpy, os, sys, json

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.path.dirname(bpy.data.filepath) or '.', 'export')
os.makedirs(OUT, exist_ok=True)

ROOTS = ('01 Outside - landing & game', '02 Inside - big top')


def safe(name):
    return ''.join(ch if ch.isalnum() or ch in ' -_&' else '_' for ch in name).strip()


written = []
for rn in ROOTS:
    root = bpy.data.collections.get(rn)
    if not root:
        continue
    for c in root.children:
        objs = [o for o in c.all_objects if o.type in ('MESH', 'EMPTY', 'ARMATURE', 'CURVE', 'LIGHT')]
        if not objs:
            continue
        hidden = [o for o in objs if o.hide_get()]
        for o in hidden:
            o.hide_set(False)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            try:
                o.select_set(True)
            except RuntimeError:
                pass  # in a collection excluded from the view layer
        path = os.path.join(OUT, safe(c.name) + '.glb')
        bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_extras=True,
                                  export_apply=True, export_yup=True, export_lights=True, export_animations=True)
        for o in hidden:
            o.hide_set(True)
        written.append(path)
        print('EXPORTED', path, len(objs))

# what changed since the file was built: every original object carries its starting position (webStart)
changes = {'added': [], 'removed': [], 'moved': []}
for o in bpy.data.objects:
    start = o.get('webStart')
    if start is None:
        changes['added'].append({'name': o.name, 'type': o.type, 'collection': o.users_collection[0].name if o.users_collection else None})
        continue
    now = [round(v, 3) for v in list(o.matrix_world.translation) + list(o.matrix_world.to_euler()) + list(o.matrix_world.to_scale())]
    if any(abs(a - b) > 1e-3 for a, b in zip(now, start)):
        changes['moved'].append({'name': o.name, 'component': o.get('webComp'), 'was': list(start), 'now': now})
known = set(bpy.data.objects.keys())
changes['removed'] = [n for n in json.loads(bpy.data.texts['webStart_names'].as_string()) if n not in known] if 'webStart_names' in bpy.data.texts else []
with open(os.path.join(OUT, 'changes.json'), 'w') as f:
    json.dump(changes, f, indent=1)
print('CHANGES', {k: len(v) for k, v in changes.items()}, '->', OUT)
