"""Builds tent.blend from the big top the site draws in code (see scripts/export-tent.mjs).

    "D:/New folder/blender.exe" -b --factory-startup --python scripts/blender/tent_blend.py -- <tent.glb> <tent.blend>

Imports the exported glTF, then rebuilds each "STRIPES|red|bone|gores|part" material as a procedural shader:
red and bone gores by angle round the king pole, as the site's canvas shader paints them. Textures are packed
into the .blend so it opens anywhere.
"""
import math
import sys

import bpy

argv = sys.argv[sys.argv.index("--") + 1 :]
src, dst = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)


def node(nt, idname, **props):
    n = nt.nodes.new(idname)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def stripes(mat, red, bone, gores, part):
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = node(nt, "ShaderNodeOutputMaterial")
    bsdf = node(nt, "ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], out.inputs["Surface"])
    geo = node(nt, "ShaderNodeNewGeometry")
    sep = node(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Position"], sep.inputs[0])
    # three.js angle atan(x, z); glTF's +z is Blender's -y
    negy = node(nt, "ShaderNodeMath", operation="MULTIPLY")
    nt.links.new(sep.outputs["Y"], negy.inputs[0])
    negy.inputs[1].default_value = -1.0
    ang = node(nt, "ShaderNodeMath", operation="ARCTAN2")
    nt.links.new(sep.outputs["X"], ang.inputs[0])
    nt.links.new(negy.outputs[0], ang.inputs[1])
    scale = node(nt, "ShaderNodeMath", operation="MULTIPLY")
    nt.links.new(ang.outputs[0], scale.inputs[0])
    scale.inputs[1].default_value = gores / (2 * math.pi)
    fr = node(nt, "ShaderNodeMath", operation="FRACT")
    nt.links.new(scale.outputs[0], fr.inputs[0])
    st = node(nt, "ShaderNodeMath", operation="GREATER_THAN")
    nt.links.new(fr.outputs[0], st.inputs[0])
    st.inputs[1].default_value = 0.5
    mix = node(nt, "ShaderNodeMix", data_type="RGBA")
    nt.links.new(st.outputs[0], mix.inputs["Factor"])
    a = mix.inputs[6]  # A (colour)
    b = mix.inputs[7]  # B (colour)
    a.default_value = (*red, 1.0)
    b.default_value = (*bone, 1.0)
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.9
    mat.name = f"Tent canvas ({part})"


done = 0
for mat in bpy.data.materials:
    if not mat.name.startswith("STRIPES|"):
        continue
    _, r, b, g, part = mat.name.split("|")[:5]
    part = part.split(".")[0]
    stripes(mat, tuple(map(float, r.split(","))), tuple(map(float, b.split(","))), float(g), part)
    done += 1

# tidy: the outside and the inside in their own collections. On the site the two are never drawn together
# (the camera sees one or the other), so they overlap in place; the inside starts hidden, tick it on to see it.
scene_coll = bpy.context.scene.collection
halves = {"tent-exterior": "Tent outside", "tent-interior": "Tent inside"}
for key, label in halves.items():
    top = next((o for o in bpy.data.objects if o.name.startswith(key)), None)
    if top is None:
        continue
    top.name = label
    coll = bpy.data.collections.new(label)
    scene_coll.children.link(coll)
    stack = [top]
    while stack:
        ob = stack.pop()
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        coll.objects.link(ob)
        stack.extend(ob.children)
leftover = [o for o in scene_coll.objects if o.name == "BigTop" or o.name.startswith("BigTop")]
for o in leftover:
    for ch in o.children:
        mw = ch.matrix_world.copy()
        ch.parent = None
        ch.matrix_world = mw
    bpy.data.objects.remove(o)
inside = bpy.context.view_layer.layer_collection.children.get("Tent inside")
if inside:
    inside.hide_viewport = True
    bpy.data.collections["Tent inside"].hide_render = True

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=dst, compress=True)
print(f"TENT_BLEND objects={len(bpy.data.objects)} meshes={len(bpy.data.meshes)} stripes={done} saved={dst}")
