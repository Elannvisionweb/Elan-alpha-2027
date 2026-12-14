"""Victorian circus plaza ground: geometry, PBR materials, preview lighting, renders, .blend and GLB.

  blender -b --factory-startup -P scripts/blender/ground/build_ground.py -- <asset dir> [preview|final]

<asset dir> holds textures/ (from gen_ground_textures.py). Writes plaza_ground.blend, plaza_ground.glb
(raw; optimise with gltf-transform) and renders/*.png.

The ground is laid out in the site's own world, like the user's 'tent send.blend': Blender x = site x,
Blender y = -site z, ground level at z = 0 (the site lifts it to GROUND_Y). Tent radius 80, door at -y.

  plaza         the open ground, x ±55, from the gate (site z 219) to the tent wall; 6 m stone tile
  path          the central walk to the door, 12 m wide; darker slabs laid across it, 4 m tile
  medallion_*   the inlaid compass medallions on the walk (r 5.9 m, and a small one by the door)
  brass_inlays  real geometry, 3 mm proud: border strips down both sides of the walk, the medallions'
                outer rings, diamonds down the walk's centre, bands across it at either end, and rings
                round the rides
  puddle_*, wet_*   decals 2 mm up: small puddles, damp glossy patches
  preview_*     lights, bulbs and cameras for the renders only (not exported)
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
ROOT = os.path.abspath(args[0])
MODE = args[1] if len(args) > 1 else 'final'
TEX = os.path.join(ROOT, 'textures')
os.makedirs(os.path.join(ROOT, 'renders'), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.unit_settings.system = 'METRIC'

TENT_R = 80.2
X_MAX = 55.0
Z_GATE = 219.0  # site z of the plaza's near edge
PATH_W2 = 6.0
MED_A = (0.0, 140.0, 5.9)  # site x, site z, radius
MED_B = (0.0, 101.0, 3.25)
RIDES = [(21.6, 149.4, 11.6), (-20.7, 123.8, 10.2), (-31.0, 148.0, 12.8)]  # rings round the rides (RoadProps)


def W(x, z, h=0.0):
    """site (x, z) to Blender"""
    return Vector((x, -z, h))


def coll(name):
    c = bpy.data.collections.new(name)
    S.collection.children.link(c)
    return c


GROUND = coll('ground')
DECALS = coll('wet')
PREVIEW = coll('preview_lighting')


def link(ob, c):
    c.objects.link(ob)
    return ob


# ───────────────────────────── images and materials ─────────────────────────────

def img(name, color=False):
    path = os.path.join(TEX, name)
    im = bpy.data.images.load(path, check_existing=True)
    if not color:
        im.colorspace_settings.name = 'Non-Color'
    return im


def gltf_output_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g:
        return g
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g.nodes.new('NodeGroupInput')
    return g


def pbr(name, prefix, metal=False, macro=0.0, render=True):
    """a stone/brass PBR material from a texture set. `render` adds what only Blender's renderer uses:
    the AO map darkening the base colour and a large world-space mottle that hides the tile's repeat.
    The exported copy stays plain, so the glTF exporter maps every channel."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    def tex(file, color=False, x=-700, y=0):
        t = N.new('ShaderNodeTexImage')
        t.image = img(file, color)
        t.location = (x, y)
        t.interpolation = 'Cubic' if 'height' in file else 'Linear'
        return t
    bc = tex(f'{prefix}_basecolor.png', True, y=400)
    rg = tex(f'{prefix}_roughness.png', y=100)
    nm = tex(f'{prefix}_normal.png', y=-200)
    ao = tex(f'{prefix}_ao.png', y=-500)
    nmap = N.new('ShaderNodeNormalMap')
    nmap.location = (-350, -200)
    nmap.inputs['Strength'].default_value = 1.0
    Lk.new(nm.outputs['Color'], nmap.inputs['Color'])
    Lk.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    Lk.new(rg.outputs['Color'], bsdf.inputs['Roughness'])
    if metal:
        mt = tex(f'{prefix}_metallic.png', y=-800)
        Lk.new(mt.outputs['Color'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.5
    # glTF occlusion
    gg = N.new('ShaderNodeGroup')
    gg.node_tree = gltf_output_group()
    gg.location = (0, -600)
    Lk.new(ao.outputs['Color'], gg.inputs['Occlusion'])
    if render:
        mul = N.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 0.85
        mul.location = (-300, 400)
        Lk.new(bc.outputs['Color'], mul.inputs[6])
        Lk.new(ao.outputs['Color'], mul.inputs[7])
        col = mul.outputs[2]
        if macro > 0:
            tc = N.new('ShaderNodeTexCoord')
            nz = N.new('ShaderNodeTexNoise')
            nz.inputs['Scale'].default_value = 0.045
            nz.inputs['Detail'].default_value = 3
            Lk.new(tc.outputs['Object'], nz.inputs['Vector'])
            mr = N.new('ShaderNodeMapRange')
            mr.inputs['From Min'].default_value = 0.3
            mr.inputs['From Max'].default_value = 0.7
            mr.inputs['To Min'].default_value = 1 - macro
            mr.inputs['To Max'].default_value = 1 + macro
            Lk.new(nz.outputs['Fac'], mr.inputs['Value'])
            mul2 = N.new('ShaderNodeMix')
            mul2.data_type = 'RGBA'
            mul2.blend_type = 'MULTIPLY'
            mul2.inputs['Factor'].default_value = 1.0
            Lk.new(col, mul2.inputs[6])
            Lk.new(mr.outputs['Result'], mul2.inputs[7])
            col = mul2.outputs[2]
        Lk.new(col, bsdf.inputs['Base Color'])
    else:
        Lk.new(bc.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def decal(name, mask_file, color, rough, alpha, spec=0.5):
    """an alpha-masked overlay: puddle water or a damp, glossy patch"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, Lk = m.node_tree.nodes, m.node_tree.links
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    t = N.new('ShaderNodeTexImage')
    t.image = img(mask_file)
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = spec
    mth = N.new('ShaderNodeMath')
    mth.operation = 'MULTIPLY'
    mth.inputs[1].default_value = alpha
    Lk.new(t.outputs['Color'], mth.inputs[0])
    Lk.new(mth.outputs['Value'], bsdf.inputs['Alpha'])
    try:
        m.surface_render_method = 'DITHERED'
    except Exception:
        pass
    m.use_backface_culling = True
    return m


def emit(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N = m.node_tree.nodes
    for n in list(N):
        if n.type == 'BSDF_PRINCIPLED':
            N.remove(n)
    e = N.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*color, 1)
    e.inputs['Strength'].default_value = strength
    out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    m.node_tree.links.new(e.outputs[0], out.inputs['Surface'])
    return m


MAT = {
    'plaza': pbr('plaza_stone', 'plaza', macro=0.12),
    'path': pbr('path_stone', 'path', macro=0.08),
    'medallion': pbr('medallion_inlay', 'medallion', metal=True),
    'brass': pbr('aged_brass', 'brass', metal=True),
}
# shallow water: the stone still shows through it, darkened, under a mirror-smooth surface
PUDDLE = [decal(f'puddle_{i}', f'puddle_{i}_mask.png', (0.02, 0.021, 0.025), 0.02, 0.72, 0.6) for i in range(4)]
WET = [decal(f'wet_{i}', f'wet_{i}_mask.png', (0.03, 0.031, 0.035), 0.16, 0.6) for i in range(4)]


# ───────────────────────────── geometry ─────────────────────────────

def mesh_from_bm(name, bm, mat, c):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    return link(ob, c)


def planar_uv(ob, scale, origin=(0.0, 0.0)):
    """world-planar UVs: one texture tile per `scale` metres, from `origin`"""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            w = ob.matrix_world @ v
            uv[li].uv = ((w.x - origin[0]) / scale, (w.y - origin[1]) / scale)


def grid(name, x0, x1, y0, y1, cell, mat, c):
    bm = bmesh.new()
    nx = max(1, round((x1 - x0) / cell))
    ny = max(1, round((y1 - y0) / cell))
    vs = [[bm.verts.new((x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    return mesh_from_bm(name, bm, mat, c)


def cutter(name, kind, **k):
    if kind == 'cyl':
        bpy.ops.mesh.primitive_cylinder_add(vertices=k.get('n', 128), radius=k['r'], depth=2, location=k['loc'])
    else:
        bpy.ops.mesh.primitive_cube_add(size=1, location=k['loc'])
        bpy.context.active_object.scale = k['size']
    ob = bpy.context.active_object
    ob.name = name
    return ob


def subtract(target, cutters):
    for ct in cutters:
        md = target.modifiers.new('cut', 'BOOLEAN')
        md.operation = 'DIFFERENCE'
        md.solver = 'EXACT'
        md.object = ct
        with bpy.context.temp_override(object=target, active_object=target, selected_objects=[target]):
            bpy.ops.object.modifier_apply(modifier=md.name)


def disc(name, cx, cz, r, mat, c, uv_size):
    """a flat disc, fanned from the centre, UVs mapping a uv_size-metre square on it"""
    bm = bmesh.new()
    n = 160
    ctr = bm.verts.new(W(cx, cz))
    rings = [0.33, 0.66, 1.0]
    vs = [[bm.verts.new(W(cx + r * f * math.cos(2 * math.pi * i / n), cz + r * f * math.sin(2 * math.pi * i / n))) for i in range(n)] for f in rings]
    for i in range(n):
        bm.faces.new((ctr, vs[0][i], vs[0][(i + 1) % n]))
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    ob = mesh_from_bm(name, bm, mat, c)
    planar_uv(ob, uv_size, (cx - uv_size / 2, -cz - uv_size / 2))
    return ob


# the plaza: everything but the walk and the tent
plaza = grid('plaza', -X_MAX, X_MAX, -Z_GATE, -74.0, 2.5, MAT['plaza'], GROUND)
tent_cut = cutter('_tent', 'cyl', r=TENT_R, loc=(0, 0, 0), n=256)
walk_cut = cutter('_walk', 'box', loc=(0, -150, 0), size=(PATH_W2 * 2, 200, 2))
subtract(plaza, [tent_cut, walk_cut])
planar_uv(plaza, 6.0)

# the walk, minus the tent and the medallions' seats
path = grid('path', -PATH_W2, PATH_W2, -Z_GATE, -74.0, 2.0, MAT['path'], GROUND)
med_cuts = [cutter(f'_med{i}', 'cyl', r=m[2], loc=W(m[0], m[1]), n=160) for i, m in enumerate((MED_A, MED_B))]
subtract(path, [tent_cut] + med_cuts)
planar_uv(path, 4.0, (-PATH_W2, 0.0))
for ob in [tent_cut, walk_cut] + med_cuts:
    bpy.data.objects.remove(ob, do_unlink=True)

disc('medallion_main', MED_A[0], MED_A[1], MED_A[2], MAT['medallion'], GROUND, 12.0)
# the small medallion by the door: the same inlay at a little over half size
disc('medallion_door', MED_B[0], MED_B[1], MED_B[2], MAT['medallion'], GROUND, 12.0 * MED_B[2] / MED_A[2])

# ── brass inlays: real geometry, set 3 mm proud with bevelled sides ──
H = 0.003
bm = bmesh.new()


def band(p0, p1, w):
    """a strip from p0 to p1 (Blender xy), w wide, H tall"""
    d = (p1 - p0).normalized()
    n = Vector((-d.y, d.x, 0)) * (w / 2)
    tops = [bm.verts.new(p + o + Vector((0, 0, H))) for p, o in ((p0, n), (p1, n), (p1, -n), (p0, -n))]
    bots = [bm.verts.new(p + o * 1.25) for p, o in ((p0, n), (p1, n), (p1, -n), (p0, -n))]
    bm.faces.new(tops[::-1] if False else tops)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((bots[i], bots[j], tops[j], tops[i]))


def annulus(cx, cz, r0, r1, n=192):
    ins = [bm.verts.new(W(cx + r0 * math.cos(2 * math.pi * i / n), cz + r0 * math.sin(2 * math.pi * i / n), H)) for i in range(n)]
    outs = [bm.verts.new(W(cx + r1 * math.cos(2 * math.pi * i / n), cz + r1 * math.sin(2 * math.pi * i / n), H)) for i in range(n)]
    insb = [bm.verts.new(W(cx + (r0 - 0.004) * math.cos(2 * math.pi * i / n), cz + (r0 - 0.004) * math.sin(2 * math.pi * i / n))) for i in range(n)]
    outb = [bm.verts.new(W(cx + (r1 + 0.004) * math.cos(2 * math.pi * i / n), cz + (r1 + 0.004) * math.sin(2 * math.pi * i / n))) for i in range(n)]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ins[i], ins[j], outs[j], outs[i]))
        bm.faces.new((outs[i], outs[j], outb[j], outb[i]))
        bm.faces.new((insb[i], insb[j], ins[j], ins[i]))


def diamond(cx, cz, a, b, w):
    """a diamond outline, a along the walk and b across it"""
    pts = [W(cx, cz - a), W(cx + b, cz), W(cx, cz + a), W(cx - b, cz)]
    for i in range(4):
        band(pts[i], pts[(i + 1) % 4], w)


def gaps(z0, z1, holes):
    """the stretches of [z0, z1] clear of the medallions (site z)"""
    segs = [(z0, z1)]
    for (_, mz, r) in holes:
        cut = (mz - r - 0.2, mz + r + 0.2)
        nxt = []
        for a, b in segs:
            if b <= cut[0] or a >= cut[1]:
                nxt.append((a, b))
            else:
                if a < cut[0]:
                    nxt.append((a, cut[0]))
                if b > cut[1]:
                    nxt.append((cut[1], b))
        segs = nxt
    return segs


wall = lambda x: math.sqrt(TENT_R ** 2 - x ** 2)
for s in (-1, 1):
    x = s * (PATH_W2 + 0.04)
    for a, b in gaps(wall(x), Z_GATE, []):
        band(W(x, a), W(x, b), 0.08)
    # a second, finer line inside it
    x2 = s * (PATH_W2 - 0.32)
    for a, b in gaps(wall(x2) + 0.3, Z_GATE - 0.3, [MED_A, MED_B]):
        band(W(x2, a), W(x2, b), 0.035)
# the medallions' outer rings
for (mx, mz, r) in (MED_A, MED_B):
    annulus(mx, mz, r - 0.06, r + 0.1)
    annulus(mx, mz, r + 0.22, r + 0.26)
# bands across the walk at the gate and the door, each with a diamond
for z in (Z_GATE - 6.0, wall(0) + 7.5):
    band(W(-PATH_W2 + 0.32, z), W(PATH_W2 - 0.32, z), 0.06)
    band(W(-PATH_W2 + 0.32, z + 0.18), W(PATH_W2 - 0.32, z + 0.18), 0.025)
    diamond(0, z + 0.09, 0.9, 0.45, 0.04)
# diamonds down the walk, in step with the festoon poles
for i in range(9):
    z = 89 + 13 * i + 6.5
    if any(abs(z - m[1]) < m[2] + 2.2 for m in (MED_A, MED_B)) or z > Z_GATE - 9 or z < wall(0) + 10:
        continue
    diamond(0, z, 0.55, 0.3, 0.035)
    diamond(0, z, 0.25, 0.14, 0.025)
# rings round the rides
for (x, z, r) in RIDES:
    annulus(x, z, r, r + 0.07, 256)
    annulus(x, z, r + 0.22, r + 0.25, 256)
brass = mesh_from_bm('brass_inlays', bm, MAT['brass'], GROUND)
planar_uv(brass, 1.0)
for p in brass.data.polygons:
    p.use_smooth = False

# ── puddles and damp patches ──
rnd = random.Random(7)


def decal_quad(name, x, z, size, mat, hgt, c):
    bm2 = bmesh.new()
    a = rnd.uniform(0, math.pi)
    sx, sy = size * rnd.uniform(0.8, 1.25), size * rnd.uniform(0.6, 1.0)
    corners = []
    for (u, v) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        px, py = u * sx / 2, v * sy / 2
        corners.append(W(x + px * math.cos(a) - py * math.sin(a), z + px * math.sin(a) + py * math.cos(a), hgt))
    vs = [bm2.verts.new(p) for p in corners]
    f = bm2.faces.new(vs)
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    uvl = bm2.loops.layers.uv.new('UVMap')
    for loop, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uvl].uv = uv
    return mesh_from_bm(name, bm2, mat, c)


PUDDLES = [(-3.2, 118, 1.6), (2.8, 124, 1.1), (-4.6, 162, 2.2), (9.5, 131, 1.4), (-12, 112, 1.8), (15, 172, 2.0), (4.1, 188, 1.3),
           (-2.5, 203, 1.7), (-18, 185, 2.4), (25, 108, 1.6), (-5.0, 92, 1.2), (7.0, 136.8, 1.3), (-8.5, 146, 1.0)]
WETS = [(-1.5, 127, 4.5), (3, 176, 5), (-9, 152, 6), (12, 118, 5), (0.5, 196, 5.5), (-20, 130, 7), (20, 192, 6), (5.6, 138.5, 3.6), (-3, 106, 4)]
for i, (x, z, s) in enumerate(WETS):
    decal_quad(f'wet_patch_{i}', x, z, s, WET[i % 4], 0.0015, DECALS)
for i, (x, z, s) in enumerate(PUDDLES):
    decal_quad(f'puddle_{i}', x, z, s, PUDDLE[i % 4], 0.0035 if abs(x) > PATH_W2 - 0.4 and abs(x) < PATH_W2 + 0.2 else 0.0025, DECALS)

# ───────────────────────────── preview lighting (renders only) ─────────────────────────────

world = bpy.data.worlds.new('night')
S.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
# night overhead, a low warm glow round the horizon from the fair's lights (something for wet stone and brass
# to catch), a little colder far up
wn, wl = world.node_tree.nodes, world.node_tree.links
tc = wn.new('ShaderNodeTexCoord')
sep = wn.new('ShaderNodeSeparateXYZ')
wl.new(tc.outputs['Generated'], sep.inputs[0])
ramp = wn.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = 0.0
ramp.color_ramp.elements[0].color = (0.022, 0.011, 0.007, 1)
ramp.color_ramp.elements[1].position = 0.12
ramp.color_ramp.elements[1].color = (0.0035, 0.0035, 0.008, 1)
wl.new(sep.outputs['Z'], ramp.inputs['Fac'])
wl.new(ramp.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 1.0


def light(name, kind, loc, color, power, **k):
    ld = bpy.data.lights.new(name, kind)
    ld.color = color
    ld.energy = power
    if kind == 'POINT':
        ld.shadow_soft_size = k.get('radius', 0.05)
        # the festoon bulbs light the stone; only the lamps and the big sources need shadow maps
        ld.use_shadow = k.get('shadow', False)
    if kind == 'AREA':
        ld.shape = 'RECTANGLE'
        ld.size, ld.size_y = k.get('size', (4, 4))
    if kind == 'SUN':
        ld.angle = 0.01
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = k.get('rot', (0, 0, 0))
    return link(ob, PREVIEW)


WARM = (1.0, 0.68, 0.42)
bulb_mat = emit('bulb_glass', (1.0, 0.72, 0.42), 45)
lamp_mat = emit('lamp_glass', (1.0, 0.75, 0.45), 25)
sign_mat = emit('sign_neon', (1.0, 0.25, 0.55), 6)
bulbs = bmesh.new()


def sphere_at(bmx, p, r):
    bmesh.ops.create_uvsphere(bmx, u_segments=10, v_segments=6, radius=r, matrix=__import__('mathutils').Matrix.Translation(p))


POLE_Z = [89 + 13 * i for i in range(9)]
top = 6.4
for i in range(len(POLE_Z) - 1):
    for (xa, xb, sag) in ((-7.2, 7.2, 1.3), (7.2, -7.2, 1.6)):
        a = W(xa, POLE_Z[i], top)
        b = W(xb, POLE_Z[i + 1], top - 0.3)
        n = 10
        for k in range(1, n):
            t = k / n
            p = a.lerp(b, t)
            p.z -= sag * 4 * t * (1 - t)
            sphere_at(bulbs, p, 0.06)
            if k % 2 == 1:
                light(f'bulb_{i}_{k}_{xa}', 'POINT', p, WARM, 320, radius=0.06)
for s in (-1, 1):
    for z in (100, 126, 152, 178, 204):
        p = W(s * 9.0, z, 4.6)
        light(f'lamp_{s}_{z}', 'POINT', p, (1.0, 0.68, 0.38), 1600, radius=0.18, shadow=True)
        sphere_at(bulbs, p, 0.16)
bob = mesh_from_bm('preview_bulbs', bulbs, bulb_mat, PREVIEW)
# the tent's red glow through its door, a warm core in the opening
light('tent_red', 'AREA', W(0, 81.5, 3.4), (1.0, 0.24, 0.16), 26000, size=(10, 6.5), rot=(-math.pi / 2, 0, 0))
light('door_warm', 'AREA', W(0, 81.0, 2.8), (1.0, 0.62, 0.35), 7000, size=(4.5, 5.5), rot=(-math.pi / 2, 0, 0))
# purple from the sky and the stage's spill, the moon behind the wheel
light('purple_fill', 'AREA', W(-10, 150, 45), (0.55, 0.32, 1.0), 2500, size=(80, 80))
light('stage_spill', 'AREA', W(-34, 100, 8), (0.8, 0.2, 0.9), 2500, size=(14, 6), rot=(math.radians(80), 0, math.radians(-120)))
moon = light('moon', 'SUN', (0, 0, 50), (0.62, 0.72, 1.0), 0.35)
moon.rotation_euler = (math.radians(62), 0, math.radians(200))
# an illuminated signboard off to the side of the walk
light('sign_glow', 'AREA', W(16, 160, 3.5), (1.0, 0.3, 0.55), 3000, size=(3, 2), rot=(math.radians(90), 0, math.radians(-60)))

# ───────────────────────────── cameras and renders ─────────────────────────────


def camera(name, loc, target, lens, fit='HORIZONTAL'):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_fit = fit
    cd.clip_start = 0.05
    cd.clip_end = 600
    ob = link(bpy.data.objects.new(name, cd), PREVIEW)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return ob


CAMS = {
    'angled': camera('cam_angled', W(15, 172, 8.5), W(-1, 132, 0), 30),
    'closeup': camera('cam_closeup', W(3.4, 134.4, 1.05), W(2.2, 137.1, 0), 34),
    'gate': camera('cam_gate', W(0, 168, 2.2), W(0, 80, 2.0), 25.7, 'VERTICAL'),
}

try:
    S.render.engine = 'BLENDER_EEVEE'
except TypeError:
    S.render.engine = 'BLENDER_EEVEE_NEXT'
ee = S.eevee
ee.taa_render_samples = 48 if MODE == 'final' else 12
for attr, val in (('use_raytracing', True), ('use_shadows', True)):
    try:
        setattr(ee, attr, val)
    except Exception:
        pass
try:
    ee.ray_tracing_options.resolution_scale = '1'
    ee.ray_tracing_options.screen_trace_quality = 0.9
except Exception:
    pass
S.view_settings.view_transform = 'AgX'
try:
    S.view_settings.look = 'AgX - Medium High Contrast'
except TypeError:
    pass
S.view_settings.exposure = -0.7
S.render.resolution_x, S.render.resolution_y = (1600, 900) if MODE == 'final' else (800, 450)
S.render.image_settings.file_format = 'PNG'
for k, cam in CAMS.items():
    S.camera = cam
    S.render.filepath = os.path.join(ROOT, 'renders', f'{k}.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', k)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'plaza_ground.blend'), relative_remap=True)

# ───────────────────────────── export: plain materials, no preview rig ─────────────────────────────
if MODE == 'final':
    plain = {k: pbr(f'{v.name}', p, metal=(k in ('medallion', 'brass')), render=False) for (k, v), p in zip(MAT.items(), ('plaza', 'path', 'medallion', 'brass'))}
    for ob in GROUND.objects:
        for k, v in MAT.items():
            if ob.data.materials and ob.data.materials[0] == v:
                ob.data.materials[0] = plain[k]
    bpy.ops.object.select_all(action='DESELECT')
    for ob in list(GROUND.objects) + list(DECALS.objects):
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'plaza_ground.glb'), export_format='GLB', use_selection=True,
                              export_yup=True, export_apply=True, export_image_format='AUTO', export_lights=False, export_cameras=False)
    print('exported')
