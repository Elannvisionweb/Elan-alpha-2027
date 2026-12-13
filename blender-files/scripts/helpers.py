"""Shared helpers for the Blender build scripts in this folder (run inside Blender via MCP or `blender --python`).

Everything is modelled Z-up in metres; the glTF exporter turns it Y-up for three.js.
"""
import math

import bmesh
import bpy
from mathutils import Vector

sc = bpy.context.scene


def coll(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in sc.collection.children:
        sc.collection.children.link(c)
    return c


def mat(name, color=(0.8, 0.8, 0.8), metal=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 6
    return m


def new_obj(name, bm, material, collection):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(bpy.data.materials[material])
    ob = bpy.data.objects.new(name, me)
    collection.objects.link(ob)
    return ob


def smooth_profile(pts, n=6):
    """Catmull-Rom through (r, z) points."""
    out = []
    P = [pts[0]] + list(pts) + [pts[-1]]
    for k in range(1, len(P) - 2):
        p0, p1, p2, p3 = [Vector(p) for p in P[k - 1:k + 3]]
        for s in range(n):
            t = s / n
            v = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            out.append((v.x, v.y))
    out.append(pts[-1])
    return out


def lathe_bm(prof, segs, bm=None, offset=(0, 0, 0), radial=None):
    """Revolve (r, z) points about Z. `radial(i, a, r, z)` may return a new radius per vertex."""
    bm = bm or bmesh.new()
    rings = []
    for (r, z) in prof:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            rr = radial(i, a, r, z) if radial else r
            ring.append(bm.verts.new((offset[0] + rr * math.cos(a), offset[1] + rr * math.sin(a), offset[2] + z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            f.smooth = True
    return bm


def lathe(name, prof, segs, material, collection, radial=None):
    return new_obj(name, lathe_bm(prof, segs, radial=radial), material, collection)


def tube_bm(points, radius, sides=8, bm=None):
    """A tube along a polyline (Vectors), no caps."""
    bm = bm or bmesh.new()
    rings = []
    for k, p in enumerate(points):
        t = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        rings.append([bm.verts.new(p + radius * (math.cos(2 * math.pi * s / sides) * u + math.sin(2 * math.pi * s / sides) * v)) for s in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for s in range(sides):
            f = bm.faces.new((a[s], a[(s + 1) % sides], b[(s + 1) % sides], b[s]))
            f.smooth = True
    return bm


def sphere_bm(center, radius, bm=None, seg=10, rings=6):
    bm = bm or bmesh.new()
    res = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=radius)
    bmesh.ops.translate(bm, verts=res['verts'], vec=Vector(center))
    for f in bm.faces:
        f.smooth = True
    return bm


def bake_ao(obj, size, path, samples=64, distance=1.0, occluders=()):
    """Bakes ambient occlusion for `obj` into a new image (in its first UV map) and saves it to `path`."""
    try:
        sc.render.engine = 'CYCLES'
    except TypeError as e:
        raise RuntimeError(f'Cycles unavailable: {e}')
    sc.cycles.samples = samples
    sc.cycles.device = 'CPU'
    sc.world = sc.world or bpy.data.worlds.new('World')
    sc.world.light_settings.distance = distance
    img = bpy.data.images.new(f'{obj.name}_ao', size, size, alpha=False, float_buffer=False)
    img.generated_color = (1, 1, 1, 1)
    added = []
    for m in obj.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = img
        m.node_tree.nodes.active = n
        added.append((m, n))
    for o in occluders:
        o.hide_render = False
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    sc.render.bake.margin = 8
    sc.render.bake.use_selected_to_active = False
    bpy.ops.object.bake(type='AO', margin=8)
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    for m, n in added:
        m.node_tree.nodes.remove(n)
    return img


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o
