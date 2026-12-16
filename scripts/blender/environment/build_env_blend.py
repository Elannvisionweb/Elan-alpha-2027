"""
Builds elan-world.blend: the site's whole 3D world (landing, walkable game, inside the big top) as one organised,
editable Blender file.

    blender -b --factory-startup -P scripts/blender/environment/build_env_blend.py -- \
        D:/ELAN-world/web-scene.glb  D:/ELAN-world/elan-world.blend  <project root>

Inputs:
  web-scene.glb       the live scene, captured by scripts/blender/environment-capture.mjs (src/dev/sceneExport.ts)
  plaza_ground.blend  the plaza ground's own Blender source (asset-src/ground-plaza), with its real PBR materials
  joker-player.glb    the walker, with his rig and animations (public/assets/cast)

Every object keeps custom properties from the site: webComp (the React component that builds it, e.g.
"Zone>ProniteStage"), zone (outside / inside / shared) and webHidden. Collections follow those components, so an
edit can be traced back to the code or model it came from. Coordinates are the site's own (1 unit = 1 m; Blender
x, y, z = site x, -z, y).
"""
import bpy, sys, os, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, ROOT = argv[0], argv[1], argv[2]
PLAZA = os.path.join(ROOT, 'asset-src', 'ground-plaza', 'plaza_ground.blend')
JOKER = os.path.join(ROOT, 'public', 'assets', 'cast', 'joker-player.glb')
GROUND_Y = 12.8
OUT_Z = 168.0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

# ---------------------------------------------------------------- import the live scene
bpy.ops.import_scene.gltf(filepath=SRC)
imported = list(bpy.data.objects)


def comp_of(o):
    while o is not None:
        c = o.get('webComp')
        if c:
            for pre in ('Bridge>', 'World>'):
                if c.startswith(pre):
                    c = c[len(pre):]
            return c
        o = o.parent
    return ''


def zone_of(o):
    while o is not None:
        z = o.get('zone')
        if z and z != 'shared':
            return z
        o = o.parent
    return 'shared'


# ---------------------------------------------------------------- collections
def coll(name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in (parent or scene.collection).children:
        (parent or scene.collection).children.link(c)
    return c


ROOT_C = coll('ELAN World')
OUT_C = coll('01 Outside - landing & game', ROOT_C)
IN_C = coll('02 Inside - big top', ROOT_C)
LIGHT_C = coll('03 Lights', ROOT_C)
WEB_C = coll('99 Web-only (hidden)', ROOT_C)

# (match in the component path, collection, parent) - first match wins
RULES = [
    ('ExploreMode>Props>ExploreWorld', 'Game - fence & paved yard', OUT_C),
    ('ExploreMode>Props>Kiosk', 'Game - info kiosks', OUT_C),
    ('ExploreMode>Player', None, None),  # the rig's empties: the real Joker comes from his own file
    ('TentExterior', 'Tent - outside', OUT_C),
    ('PlazaInlays', None, WEB_C),  # the plaza's .blend brings the same inlays with real materials
    ('MidwayAvenue', 'Avenue - festoon poles, bulbs, banners', OUT_C),
    ('RoadProps', 'Road - rides, wagons, stalls (Blender layout)', OUT_C),
    ('ProniteStage', 'Pronite stage', OUT_C),
    ('FerrisWheel', 'Giant wheel', OUT_C),
    ('LampPosts', 'Lamp posts', OUT_C),
    ('Signpost', 'Signpost', OUT_C),
    ('TitleSign', 'Title sign - ELAN & NVISION', OUT_C),
    ('MidwayCurtain', 'Gate curtain', OUT_C),
    ('NightSky', 'Sky, skyline & far field', OUT_C),
    ('Skyline', 'Sky, skyline & far field', OUT_C),
    ('FarField', 'Sky, skyline & far field', OUT_C),
    ('MidwayFog', 'Sky, skyline & far field', OUT_C),
    ('Fireworks', 'Sky, skyline & far field', OUT_C),
    ('House>Crowd', 'Audience - crowd', IN_C),
    ('House', 'Audience - programmes, watcher', IN_C),
    ('Turntable>CarouselCore', 'Ring - carousel core', IN_C),
    ('Turntable>Aerialist', 'Ring - acts (aerialist, balancer, trapeze)', IN_C),
    ('Turntable>Balancer', 'Ring - acts (aerialist, balancer, trapeze)', IN_C),
    ('Turntable>Trapeze', 'Ring - acts (aerialist, balancer, trapeze)', IN_C),
    ('Turntable', 'Ring - turntable, crown, chase lights', IN_C),
    ('InsideShow', 'Curtains & canopy', IN_C),
    ('BigTop', 'Big top - interior', IN_C),
    ('Halos', 'Atmosphere - halos, shafts, fog', IN_C),
    ('MoonShafts', 'Atmosphere - halos, shafts, fog', IN_C),
    ('GroundFog', 'Atmosphere - halos, shafts, fog', IN_C),
    ('RedBalloon', 'Ring - acts (aerialist, balancer, trapeze)', IN_C),
    ('UvPaint', 'Atmosphere - halos, shafts, fog', IN_C),
]

drop = []
DEBUG = os.environ.get('ENV_DEBUG')
for o in imported:
    c = comp_of(o)
    target = None
    if o.type == 'LIGHT':
        target = LIGHT_C
    else:
        for key, name, parent in RULES:
            if key in c:
                if name is None and parent is None:
                    drop.append(o)
                    target = 'drop'
                elif name is None:
                    target = parent
                else:
                    target = coll(name, parent)
                break
    if DEBUG and DEBUG in o.name:
        print('DBG', o.name, repr(c), target if isinstance(target, str) else getattr(target, 'name', None))
    if target == 'drop':
        continue
    if target is None:
        # post-processing quads, beams, the fly's flap dip and other screen tricks: kept, but out of the way
        target = WEB_C if zone_of(o) != 'inside' else coll('Big top - interior', IN_C)
    for uc in list(o.users_collection):
        uc.objects.unlink(o)
    target.objects.link(o)
    if o.get('webHidden'):
        o.hide_set(True)
        o.hide_render = True

for o in drop:
    bpy.data.objects.remove(o, do_unlink=True)

# the web ground: a flat 110 x 145 m sheet whose look lives in a shader; the plaza's own meshes replace it
avenue = bpy.data.collections.get('Avenue - festoon poles, bulbs, banners')
if avenue:
    for o in list(avenue.objects):
        if o.type == 'MESH':
            d = o.dimensions
            if d.x > 90 and d.y > 90 and d.z < 1.0:
                avenue.objects.unlink(o)
                WEB_C.objects.link(o)
                o.name = 'web_ground_sheet (shader look, replaced by Plaza ground)'

# sheets that only make sense with the site's shaders: fog layers and the puddles' mirror plane (kept, hidden)
for o in bpy.data.objects:
    c = o.get('webComp') or ''
    if 'MidwayFog' in c or 'GroundFog' in c or 'Reflector' in o.name:
        for uc in list(o.users_collection):
            uc.objects.unlink(o)
        WEB_C.objects.link(o)

# ---------------------------------------------------------------- the plaza ground, from its own .blend
if os.path.exists(PLAZA):
    with bpy.data.libraries.load(PLAZA, link=False) as (src, dst):
        dst.collections = [c for c in src.collections if c in ('ground', 'wet')]
    # its textures sit beside it (//textures/...): point them there before packing
    pdir = os.path.dirname(PLAZA)
    for im in bpy.data.images:
        if im.filepath.startswith('//') and not im.packed_file:
            cand = os.path.join(pdir, im.filepath[2:].replace('\\', '/'))
            if os.path.exists(cand):
                im.filepath = cand
                im.reload()
    pc = coll('Plaza ground - Victorian paving & brass', OUT_C)
    for c in dst.collections:
        if c is None:
            continue
        c.name = 'Plaza - ' + ('stone, path, medallions, inlays' if c.name.startswith('ground') else 'wet patches & puddles')
        pc.children.link(c)
        for o in c.all_objects:
            # the plaza .blend sits at ground level 0; the site lifts it to GROUND_Y
            if o.parent is None:
                o.location.z += GROUND_Y

# ---------------------------------------------------------------- glows: added light, not grey cards
def make_glow(mat):
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return
    col_link = next((l for l in nt.links if l.to_socket == bsdf.inputs['Emission Color']), None) or \
        next((l for l in nt.links if l.to_socket == bsdf.inputs['Base Color']), None)
    col = tuple(bsdf.inputs['Emission Color'].default_value)
    if sum(col[:3]) < 0.01:
        col = tuple(bsdf.inputs['Base Color'].default_value)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    em = nt.nodes.new('ShaderNodeEmission')
    if min(col[:3]) > 0.85:
        # the site tints these per bulb at draw time; plain white reads as fog in Blender, so take the bulbs' tungsten
        col = (1.0, 0.62, 0.32, 1.0)
    em.inputs['Color'].default_value = col
    em.inputs['Strength'].default_value = 1.5
    if col_link and col_link.from_node.type == 'TEX_IMAGE':
        # the picture times its own alpha: transparent parts add nothing
        img = col_link.from_node
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1.0
        nt.links.new(img.outputs['Color'], mul.inputs['A'])
        nt.links.new(img.outputs['Alpha'], mul.inputs['B'])
        nt.links.new(mul.outputs['Result'], em.inputs['Color'])
    elif col_link:
        nt.links.new(col_link.from_socket, em.inputs['Color'])
    else:
        # no picture: the site draws a soft round falloff in code; a spherical gradient over the card's UVs does the same
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Location'].default_value = (-1, -1, 0)
        mp.inputs['Scale'].default_value = (2, 2, 1)
        gr = nt.nodes.new('ShaderNodeTexGradient')
        gr.gradient_type = 'SPHERICAL'
        pw = nt.nodes.new('ShaderNodeMath')
        pw.operation = 'POWER'
        pw.inputs[1].default_value = 2.0
        nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], gr.inputs['Vector'])
        nt.links.new(gr.outputs['Fac'], pw.inputs[0])
        nt.links.new(pw.outputs[0], em.inputs['Strength'])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(tr.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])
    em.location, tr.location, add.location = bsdf.location + Vector((0, 250)), bsdf.location + Vector((0, 400)), out.location + Vector((-180, 120))
    try:
        mat.surface_render_method = 'BLENDED'
    except Exception:
        mat.blend_method = 'BLEND'
    mat.use_backface_culling = False
    mat['webGlow'] = True


glows = 0
for m in bpy.data.materials:
    if m.get('webGlow') and m.use_nodes:
        make_glow(m)
        glows += 1
print('GLOW materials', glows)

# ---------------------------------------------------------------- night light for editing: the site lights itself in
# its shaders, so without these most props would read black. A cold moon behind the wheel and a dim violet sky.
moon_d = bpy.data.lights.new('Moon', 'SUN')
moon_d.energy = 2.2
moon_d.color = (0.72, 0.78, 1.0)
moon_d.angle = math.radians(1.5)
moon = bpy.data.objects.new('Moon (editing light)', moon_d)
LIGHT_C.objects.link(moon)
moon.rotation_euler = (Vector((355, 411, 184)).normalized().to_track_quat('Z', 'Y')).to_euler()
warm_d = bpy.data.lights.new('Festoon fill', 'AREA')
warm_d.energy = 2500
warm_d.color = (1.0, 0.68, 0.38)
warm_d.shape = 'RECTANGLE'
warm_d.size, warm_d.size_y = 16, 140
warm = bpy.data.objects.new('Festoon fill (editing light)', warm_d)
LIGHT_C.objects.link(warm)
warm.location = (0, -150, GROUND_Y + 14)

# ---------------------------------------------------------------- the walker
if os.path.exists(JOKER):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=JOKER)
    new = [o for o in bpy.data.objects if o not in before]
    jc = coll('Player - Joker (game walker)', OUT_C)
    for o in new:
        for uc in list(o.users_collection):
            uc.objects.unlink(o)
        jc.objects.link(o)
    root = bpy.data.objects.new('Joker_spawn', None)
    jc.objects.link(root)
    root.empty_display_type = 'ARROWS'
    root.location = (0, -(OUT_Z - 12), GROUND_Y)  # world.ts START: x 0, z OUT_Z - 12, facing the tent
    root.rotation_euler = (0, 0, math.pi)
    root.scale = (1.3, 1.3, 1.3)  # PLAYER_SCALE
    for o in new:
        if o.parent is None:
            o.parent = root
    for o in new:
        if o.type == 'MESH' and o.name.startswith('Icosphere'):
            # a helper inside the walker's file that the site never draws
            o.hide_set(True)
            o.hide_render = True

# ---------------------------------------------------------------- view: inside hidden at first (it sits under the tent)
def layer_coll(lc, name):
    if lc.collection.name == name:
        return lc
    for c in lc.children:
        r = layer_coll(c, name)
        if r:
            return r


vl = bpy.context.view_layer
for name, hide in (('02 Inside - big top', True), ('99 Web-only (hidden)', True)):
    lc = layer_coll(vl.layer_collection, name)
    if lc:
        lc.hide_viewport = hide
        lc.collection.hide_render = hide  # tick the camera icon on the collection to render it again
# the import's own leftover collections
for c in list(scene.collection.children):
    if c is not ROOT_C and not c.all_objects:
        bpy.data.collections.remove(c)

# ---------------------------------------------------------------- a camera where the landing's is, and a night world
cam_data = bpy.data.cameras.new('Landing camera')
cam_data.lens_unit = 'FOV'
cam_data.angle = math.radians(50 * 16 / 9 * 0.75)  # the site's 50 deg vertical fov at 16:9
cam_data.clip_end = 3000
cam = bpy.data.objects.new('Landing camera (site view)', cam_data)
ROOT_C.objects.link(cam)
cam.location = (0, -OUT_Z, 15)
look = Vector((0, -80, GROUND_Y + 10)) - cam.location
cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 1600, 900

world = bpy.data.worlds.new('Night')
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value = (0.09, 0.075, 0.15, 1)
bg.inputs[1].default_value = 1.0
scene.world = world
scene.view_settings.view_transform = 'AgX'

for area_screen in bpy.data.screens:
    for area in area_screen.areas:
        if area.type == 'VIEW_3D':
            for sp in area.spaces:
                if sp.type == 'VIEW_3D':
                    sp.clip_end = 5000

# ---------------------------------------------------------------- report and save
def count(c):
    return len(c.all_objects)


for c in ROOT_C.children_recursive:
    print('COLL', f'{count(c):6d}', c.name)
# every object's starting place, so export_parts.py can list what was edited (moved, added, removed)
import json
bpy.context.view_layer.update()
for o in bpy.data.objects:
    o['webStart'] = [round(v, 3) for v in list(o.matrix_world.translation) + list(o.matrix_world.to_euler()) + list(o.matrix_world.to_scale())]
t = bpy.data.texts.new('webStart_names')
t.write(json.dumps(list(bpy.data.objects.keys())))
# the export-back script, inside the file: Scripting tab > export_parts.py > Run Script
here = os.path.dirname(os.path.abspath(__file__))
ex = bpy.data.texts.new('export_parts.py')
ex.write(open(os.path.join(here, 'export_parts.py'), encoding='utf8').read())
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print('SAVED', OUT, 'objects', len(bpy.data.objects), 'materials', len(bpy.data.materials), 'images', len(bpy.data.images))
