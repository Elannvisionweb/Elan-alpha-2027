"""
The house: seated Victorian audience figures for the big top, as low-poly variants for instancing.

Run inside Blender (MCP execute, or `blender asset-src/blender/elan-stage.blend --python scripts/blender/audience.py`).
Each figure sits on the origin at tread height, facing +Y (three.js -Z after export), and carries a colour
attribute the site's shader reads:
  R = how much of the vertex turns with the head (head, hat, top of neck)
  G = skin (face, hands): catches the ring's glow, so the dark reads as people
  B = baked ambient occlusion
Writes asset-src/blender/audience_raw.glb with one mesh per variant, `<name>` and `<name>_lod`.
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.join(os.path.dirname(bpy.data.filepath), '..', '..')
exec(open(os.path.join(ROOT, 'scripts', 'blender', 'helpers.py')).read())

C = coll('Audience')
for o in list(C.objects):
    bpy.data.objects.remove(o, do_unlink=True)
mat('crowd', (0.1, 0.08, 0.08), 0, 0.8)
V = Vector


class Fig:
    """Collects parts into one bmesh, remembering each vertex's head weight and skin mask."""

    def __init__(self):
        self.bm = bmesh.new()
        self.tag = {}

    def add(self, fn, head=0.0, skin=0.0, face=None):
        """`face=(centre, radius)`: skin only on the front of the head and below the hairline; the rest is hair."""
        before = set(self.bm.verts)
        fn(self.bm)
        for v in self.bm.verts:
            if v not in before:
                s = skin
                if face:
                    c, r = face
                    front = min(1.0, max(0.0, ((v.co.y - c.y) / r + 0.1) / 0.45))
                    below = min(1.0, max(0.0, (c.z + 0.45 * r - v.co.z) / (0.3 * r)))
                    s = front * below
                self.tag[v] = (head, s)

    def build(self, name):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        me = bpy.data.meshes.new(name)
        tags = {v.index: self.tag.get(v, (0, 0)) for v in bm.verts}
        bm.to_mesh(me)
        bm.free()
        me.materials.append(bpy.data.materials['crowd'])
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, v in enumerate(me.vertices):
            h, s = tags.get(i, (0, 0))
            attr.data[i].color = (h, s, 1.0, 1.0)
        me.color_attributes.active_color = attr
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new(name, me)
        C.objects.link(ob)
        return ob


def ellipse_loft(bm, sections, sides=8):
    """sections: (center Vector, rx, ry) bottom to top; closed with caps."""
    rings = []
    for c, rx, ry in sections:
        rings.append([bm.verts.new(c + V((rx * math.cos(2 * math.pi * k / sides), ry * math.sin(2 * math.pi * k / sides), 0))) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def limb(bm, pts, r0, r1, sides=6):
    """a tapered tube through points, capped"""
    n = len(pts)
    rings = []
    for k, p in enumerate(pts):
        t = (pts[min(k + 1, n - 1)] - pts[max(k - 1, 0)]).normalized()
        up = V((0, 0, 1)) if abs(t.z) < 0.9 else V((1, 0, 0))
        u = t.cross(up).normalized()
        w = t.cross(u).normalized()
        r = r0 + (r1 - r0) * k / (n - 1)
        rings.append([bm.verts.new(p + r * (math.cos(2 * math.pi * s / sides) * u + math.sin(2 * math.pi * s / sides) * w)) for s in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for s in range(sides):
            bm.faces.new((a[s], a[(s + 1) % sides], b[(s + 1) % sides], b[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def ball(bm, c, r, sx=1, sy=1, sz=1, seg=8, rings=6):
    res = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    for v in res['verts']:
        v.co = V((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + c


def disc(bm, c, r, h, seg=10):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=h)
    for v in res['verts']:
        v.co += c


def cone(bm, c, r1, r2, h, seg=10):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
    for v in res['verts']:
        v.co += c + V((0, 0, h / 2))


def person(name, k=1.0, lean=0.0, skirt=False, hat=None, bun=False, arms='lap', head_turn=0.0):
    """k scales the body (children are ~0.72); lean tips the torso forward (m at the shoulders)."""
    f = Fig()
    hip = V((0, 0, 0.5 * k if k > 0.9 else 0.46))
    sh = V((0, -0.02 + lean, 1.03 * k + (0.46 - 0.5 * k if k <= 0.9 else 0)))
    W = 0.235 * k
    # torso: hips to shoulders, a little barrel through the chest
    mid = hip.lerp(sh, 0.55)
    f.add(lambda bm: ellipse_loft(bm, [(hip, 0.2 * k, 0.15 * k), (hip.lerp(sh, 0.3), 0.19 * k, 0.15 * k), (mid, 0.21 * k, 0.16 * k), (sh - V((0, 0, 0.05 * k)), 0.26 * k, 0.15 * k), (sh + V((0, 0, 0.03 * k)), 0.13 * k, 0.1 * k)]))
    neck = sh + V((0, 0.01, 0.07 * k))
    f.add(lambda bm: limb(bm, [sh, neck], 0.06 * k, 0.05 * k, 6), head=0.4)
    hc = neck + V((0, 0.015 + head_turn, 0.13 * k))
    hr = 0.112 * (k ** 0.6)
    f.add(lambda bm: ball(bm, hc, hr, 0.92, 1.0, 1.12), head=1.0, face=(hc, hr))
    # hair / hats
    if hat == 'top':
        f.add(lambda bm: (disc(bm, hc + V((0, 0, hr * 0.9)), hr * 1.6, 0.012), cone(bm, hc + V((0, 0, hr * 0.9)), hr * 0.92, hr * 1.0, 0.2 * k)), head=1.0)
    elif hat == 'bowler':
        f.add(lambda bm: (disc(bm, hc + V((0, 0, hr * 0.62)), hr * 1.42, 0.012), ball(bm, hc + V((0, 0, hr * 0.68)), hr * 1.02, 1, 1, 0.82, 8, 5)), head=1.0)
    elif hat == 'bonnet':
        f.add(lambda bm: ball(bm, hc + V((0, -0.03, hr * 0.15)), hr * 1.22, 1.05, 1.0, 1.05, 8, 6), head=1.0)
    elif hat == 'cap':
        f.add(lambda bm: (ball(bm, hc + V((0, -0.005, hr * 0.5)), hr * 1.04, 1, 1.05, 0.62, 8, 5), disc(bm, hc + V((0, hr * 0.85, hr * 0.42)), hr * 0.6, 0.01, 8)), head=1.0)
    else:
        f.add(lambda bm: ball(bm, hc + V((0, -0.02, hr * 0.28)), hr * 1.06, 1, 1, 0.9, 8, 5), head=1.0)
    if bun:
        f.add(lambda bm: ball(bm, hc + V((0, -hr * 0.85, hr * 0.55)), hr * 0.5, 1, 1, 1, 6, 4), head=1.0)
    # arms: down from the shoulders, hands resting forward
    for s in (-1, 1):
        a = sh + V((s * W, 0, -0.03 * k))
        if arms == 'lap':
            el = V((s * (W + 0.03), 0.06 + lean * 0.5, hip.z + 0.2 * k))
            hand = V((s * 0.1 * k, 0.3 * k, hip.z + 0.07))
        elif arms == 'crossed':
            el = V((s * (W + 0.02), 0.08 + lean, hip.z + 0.26 * k))
            hand = V((-s * 0.08 * k, 0.2 * k + lean, hip.z + 0.3 * k))
        else:  # chin: one hand propping the head, the other on the lap
            if s > 0:
                el = V((s * 0.12, 0.3 * k, hip.z + 0.18 * k))
                hand = hc + V((0.03, 0.1, -0.12 * k))
            else:
                el = V((s * (W + 0.03), 0.06, hip.z + 0.2 * k))
                hand = V((s * 0.1 * k, 0.3 * k, hip.z + 0.07))
        f.add(lambda bm, a=a, el=el, hand=hand: limb(bm, [a, el, hand], 0.075 * k, 0.055 * k, 6))
        f.add(lambda bm, hand=hand: ball(bm, hand, 0.052 * k, 1, 1.3, 0.8, 6, 4), skin=1.0)
    # legs: thighs forward along the bench, shins down to the tread
    if skirt:
        f.add(lambda bm: ellipse_loft(bm, [(V((0, 0.22, 0.0)), 0.34 * k, 0.4 * k), (V((0, 0.2, 0.25)), 0.3 * k, 0.36 * k), (V((0, 0.12, hip.z + 0.06)), 0.25 * k, 0.27 * k), (hip + V((0, 0, 0.1)), 0.2 * k, 0.15 * k)], 10))
    else:
        for s in (-1, 1):
            h = V((s * 0.1 * k, 0.02, hip.z))
            kn = V((s * 0.11 * k, 0.42 * k, hip.z + 0.03))
            an = V((s * 0.11 * k, 0.48 * k, 0.09))
            f.add(lambda bm, h=h, kn=kn, an=an: limb(bm, [h, kn, an], 0.1 * k, 0.065 * k, 6))
            f.add(lambda bm, an=an: ball(bm, an + V((0, 0.06, -0.04)), 0.06, 0.8, 1.7, 0.6, 6, 4))
    return f.build(name)


def bench():
    bm = bmesh.new()
    res = bmesh.ops.create_cube(bm, size=1)
    for v in res['verts']:
        v.co = V((v.co.x * 0.7, v.co.y * 0.34 - 0.06, v.co.z * 0.06 + 0.41))
    # an upright at one end, so a run of benches reads as rows of planks on legs
    res = bmesh.ops.create_cube(bm, size=1)
    for v in res['verts']:
        v.co = V((v.co.x * 0.05 + 0.3, v.co.y * 0.24 - 0.06, v.co.z * 0.4 + 0.2))
    ob = new_obj('bench', bm, 'crowd', C)
    attr = ob.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i in range(len(ob.data.vertices)):
        attr.data[i].color = (0, 0, 1, 1)
    return ob


FIGURES = [
    person('gent_top', hat='top', arms='lap'),
    person('gent_bowler', hat='bowler', arms='crossed', lean=0.04),
    person('lady_bonnet', hat='bonnet', skirt=True, arms='lap', k=0.95),
    person('lady_bun', skirt=True, bun=True, arms='chin', k=0.95, lean=0.06),
    person('child_cap', hat='cap', k=0.72, arms='lap'),
    person('gent_bare', arms='chin', lean=0.08),
]
BENCH = bench()

for o in FIGURES:
    o.location = (0, 0, 0)
print('built', [(o.name, len(o.data.polygons)) for o in FIGURES])


def bake_vertex_ao():
    """Seats everyone shoulder to shoulder on their benches over a tread, and bakes AO into Col.B."""
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 96
    sc.cycles.device = 'CPU'
    sc.world = sc.world or bpy.data.worlds.new('World')
    sc.world.light_settings.distance = 0.6
    temp = []
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
    temp.append(bpy.context.active_object)
    # a row of benches under them, and a second row behind for the next figures' knees
    for i in range(-5, 6):
        for dy, dz in ((0, 0), (-2.0, 0.4)):
            b = BENCH.copy()
            sc.collection.objects.link(b)
            b.location = (i * 0.66, dy, dz)
            temp.append(b)
    for i, o in enumerate(FIGURES):
        o.location = ((i - 2.5) * 0.66, 0, 0)
    BENCH.location = (0, 0, -50)
    for o in FIGURES + [BENCH]:
        me = o.data
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        if o is BENCH:
            o.location = (0, -1.0, 0)
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        col = me.color_attributes['Col']
        for i in range(len(me.vertices)):
            c = col.data[i].color
            col.data[i].color = (c[0], c[1], ao.data[i].color[0], 1.0)
        me.color_attributes.remove(me.color_attributes['AO'])
        me.color_attributes.active_color = me.color_attributes['Col']
    for t in temp:
        bpy.data.objects.remove(t, do_unlink=True)
    for o in FIGURES + [BENCH]:
        o.location = (0, 0, 0)


def make_lods(ratio=0.42):
    lods = []
    for o in FIGURES:
        l = o.copy()
        l.data = o.data.copy()
        l.name = l.data.name = o.name + '_lod'
        C.objects.link(l)
        m = l.modifiers.new('dec', 'DECIMATE')
        m.ratio = ratio
        bpy.ops.object.select_all(action='DESELECT')
        l.select_set(True)
        bpy.context.view_layer.objects.active = l
        bpy.ops.object.modifier_apply(modifier='dec')
        lods.append(l)
    return lods


def export(path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in C.objects:
        if o.name.startswith('bench_preview'):
            continue
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                              export_texcoords=False, export_normals=True, export_materials='NONE', export_vertex_color='ACTIVE',
                              export_active_vertex_color_when_no_material=True, export_animations=False)


if __name__ == '__main__' or True:
    for o in [o for o in C.objects if o.name.startswith('bench_preview')]:
        bpy.data.objects.remove(o, do_unlink=True)
    bake_vertex_ao()
    LODS = make_lods()
    export(os.path.join(ROOT, 'asset-src', 'blender', 'audience_raw.glb'))
    print('exported', [(o.name, len(o.data.polygons)) for o in LODS])
