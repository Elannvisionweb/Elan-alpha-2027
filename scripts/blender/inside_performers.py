"""Inside the big top, step 2 of 2: build the side performers as 3D relief models and export them.

  python scripts/inside-models.py
  "D:\\New folder\\blender.exe" -b --factory-startup -P scripts/blender/inside_performers.py

Reads asset-src/blender/inside-cut/ (colour, depth and alpha per piece, from the step-1 script) and builds one
mesh per piece: a carved, rounded front (the depth map: limbs round over, bodies swell towards their middle)
with the user's painting projected straight on, closed by a flat back. Each object's origin is its pivot, so
three.js can rock or sway it about its feet; objects stand at their place in the painting (x across, z up,
1 px = 1.35 cm, the painting's centre at x 0), facing -Y (three.js +Z after export).

Writes asset-src/blender/inside-performers.blend (kept for editing) and public/assets/inside/performers.glb.
"""
import json
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CUT = ROOT / 'asset-src' / 'blender' / 'inside-cut'
BLEND = ROOT / 'asset-src' / 'blender' / 'inside-performers.blend'
GLB = ROOT / 'public' / 'assets' / 'inside' / 'performers.glb'

S = 0.0135          # metres per pixel of the 4096-wide layer
CENTRE_X = 2048     # the painting's centre line
GROUND_Y = 2304     # the painting's bottom edge
DEPTH = 0.55        # carved depth, as a fraction of the piece's thickest half-width
BACK = 0.03         # the flat back sits this far behind the silhouette, in metres
TEX_MAX = 1024      # longest side of each texture
TRIS = {'monkeys_l': 7000, 'monkeys_r': 7000, 'troupe': 8000, 'wagon': 5000, 'cage': 3500, 'bear': 5000, 'jester': 5000}


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for b in list(block):
            block.remove(b)


def material(name, png):
    img = bpy.data.images.load(str(png))
    w, h = img.size
    k = min(1.0, TEX_MAX / max(w, h))
    if k < 1:
        img.scale(max(1, round(w * k)), max(1, round(h * k)))
    img.pack()
    img.name = f'{name}_paint'
    m = bpy.data.materials.new(f'{name}_paint')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    tex.interpolation = 'Linear'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.85
    try:
        m.surface_render_method = 'BLENDED'
    except (AttributeError, TypeError):
        pass
    return m


def build(piece):
    name = piece['name']
    h = np.load(CUT / f'{name}.npy').astype(np.float32)
    a = np.load(CUT / f'{name}_a.npy').astype(np.float32) / 255.0
    H, W = h.shape
    bx0, by0 = piece['box'][0], piece['box'][1]
    px, py = piece['pivot']
    step = max(4, round(max(W, H) / 170))
    depth = DEPTH * piece['thick'] * S
    gx = np.arange(0, W + step, step).clip(0, W - 1)
    gy = np.arange(0, H + step, step).clip(0, H - 1)
    # a cell is kept if any paint at all falls in it (the soft edges and haze stay as a thin skin)
    cov = np.zeros((len(gy) - 1, len(gx) - 1), bool)
    for j in range(len(gy) - 1):
        rows = a[gy[j]:gy[j + 1] + 1]
        for i in range(len(gx) - 1):
            cov[j, i] = rows[:, gx[i]:gx[i + 1] + 1].max() > 0.12
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    front = {}
    back = {}

    def vert(i, j, table, z_of):
        key = (i, j)
        if key not in table:
            x, y = gx[i], gy[j]
            X = (bx0 + x - px) * S
            Z = (py - (by0 + y)) * S
            table[key] = (bm.verts.new((X, z_of(x, y), Z)), (x / (W - 1), 1 - y / (H - 1)))
        return table[key]

    def front_y(x, y):
        return -float(h[y, x]) * depth

    def back_y(x, y):
        return BACK

    for j in range(len(gy) - 1):
        for i in range(len(gx) - 1):
            if not cov[j, i]:
                continue
            for table, z_of, order in ((front, front_y, (0, 1, 2, 3)), (back, back_y, (3, 2, 1, 0))):
                corners = [vert(i, j, table, z_of), vert(i + 1, j, table, z_of), vert(i + 1, j + 1, table, z_of), vert(i, j + 1, table, z_of)]
                corners = [corners[k] for k in order]
                try:
                    f = bm.faces.new([c[0] for c in corners])
                except ValueError:
                    continue
                for loop, c in zip(f.loops, corners):
                    loop[uv_layer].uv = c[1]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(material(name, CUT / f'{name}.png'))
    # its place in the painting: x across from the centre line, z up from the bottom edge
    ob.location = ((px - CENTRE_X) * S, 0, (GROUND_Y - py) * S)
    ob['side'] = piece['side']
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    target = TRIS.get(name, 2500)
    if tris > target:
        mod = ob.modifiers.new('decimate', 'DECIMATE')
        mod.ratio = target / tris
        bpy.context.view_layer.objects.active = ob
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in me.polygons:
        p.use_smooth = True
    print(f'{name:10s} {tris:6d} tris -> {sum(len(p.vertices) - 2 for p in me.polygons):6d}  depth {depth:.2f} m')
    return ob


def main():
    clear()
    pieces = json.loads((CUT / 'pieces.json').read_text())
    for p in pieces:
        build(p)
    BLEND.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True)
    kw = dict(filepath=str(GLB), export_format='GLB', use_selection=False, export_apply=True, export_yup=True,
              export_normals=True, export_texcoords=True, export_materials='EXPORT', export_extras=True)
    try:
        bpy.ops.export_scene.gltf(**kw, export_image_format='WEBP', export_image_quality=86)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    print('wrote', GLB, round(GLB.stat().st_size / 1024), 'KB')


main()
