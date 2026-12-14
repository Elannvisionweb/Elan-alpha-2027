"""
Joker (player) -> web-light character, stage 1: mesh, rig, weights, baked textures.

Run headless from the project root (Blender is at D:\\New folder\\blender.exe):
  "D:\\New folder\\blender.exe" -b --factory-startup "<Joker final fully rigged.blend>" -P scripts/blender/joker_lite_build.py -- <out.blend> <tris> <tex>

The source is a 162k-triangle sculpt with a 1811-bone Rigify rig and 32 painted layer images. This builds:
  * a ~16k-triangle body (Decimate) with one UV atlas,
  * a 31-bone skeleton (spine, arms, legs, three hat chains) fitted to the Rigify deform bones,
  * the 334 deform-bone weights merged onto those 31 bones (max 4 influences per vertex, as glTF wants),
  * one base-colour atlas and one tangent-space normal map baked from the original (so the sculpted folds survive).
Stage 2 (joker_lite_anim.py) adds Idle / Walk and exports the GLB.
"""
import bpy
import numpy as np, bmesh, math, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if len(argv) > 0 else "joker_lite.blend"
TRIS = int(argv[1]) if len(argv) > 1 else 28000
TEX = int(argv[2]) if len(argv) > 2 else 2048
ORM = int(argv[3]) if len(argv) > 3 else 1024   # occlusion/roughness/metallic, packed R/G/B

hi = bpy.data.objects["full joker body"]
src = bpy.data.objects["rig.001"]
src.data.pose_position = "REST"
for o in bpy.data.objects:  # the rig widgets are not geometry we want
    if o.name.startswith("WGT"):
        o.hide_viewport = True
        o.hide_render = True

# ───────────────────────────── the 31 bones ─────────────────────────────
B = src.data.bones
H = lambda n: Vector(B["DEF-" + n].head_local)
T = lambda n: Vector(B["DEF-" + n].tail_local)

BONES = []  # (name, head, tail, parent)
def bone(name, head, tail, parent=None):
    BONES.append((name, Vector(head), Vector(tail), parent))

bone("root", (0, 0, 0), (0, 0, 0.18))
bone("hips", H("spine"), H("spine.001"), "root")
bone("spine", H("spine.001"), H("spine.003"), "hips")
bone("chest", H("spine.003"), H("spine.004"), "spine")
bone("neck", H("spine.004"), H("spine.006"), "chest")
bone("head", H("spine.006"), T("spine.006"), "neck")
for s, S in (("L", "L"), ("R", "R")):
    bone(f"shoulder.{s}", H(f"shoulder.{S}"), T(f"shoulder.{S}"), "chest")
    bone(f"upper_arm.{s}", H(f"upper_arm.{S}"), H(f"forearm.{S}"), f"shoulder.{s}")
    bone(f"forearm.{s}", H(f"forearm.{S}"), H(f"hand.{S}"), f"upper_arm.{s}")
    bone(f"hand.{s}", H(f"hand.{S}"), T(f"hand.{S}"), f"forearm.{s}")
    bone(f"thigh.{s}", H(f"thigh.{S}"), H(f"shin.{S}"), "hips")
    bone(f"shin.{s}", H(f"shin.{S}"), H(f"foot.{S}"), f"thigh.{s}")
    bone(f"foot.{s}", H(f"foot.{S}"), H(f"toe.{S}"), f"shin.{s}")
    bone(f"toe.{s}", H(f"toe.{S}"), T(f"toe.{S}"), f"foot.{s}")
# the hat: three chains of three; the bells are folded into each chain's last bone
for chain, prefix in (("hat_front", "cap_front"), ("hat_side.L", "cap_side.L"), ("hat_side.R", "cap_side.R")):
    prev = "head"
    for i in (1, 2, 3):
        n = f"{chain}.{i:03d}"
        bone(n, H(f"{prefix}.{i:03d}"), T(f"{prefix}.{i:03d}"), prev)
        prev = n
KEEP = [b[0] for b in BONES]
print("bones:", len(KEEP))

def target(vg):
    n = vg[4:] if vg.startswith("DEF-") else vg
    side = n[-1] if n.endswith((".L", ".R")) else None
    base = n.rsplit(".", 1)[0] if side else n
    if n.startswith(("f1_", "f2_", "f3_")):
        return "head"
    if n == "spine":
        return "hips"
    if n in ("spine.001", "spine.002"):
        return "spine"
    if n == "spine.003":
        return "chest"
    if n in ("spine.004", "spine.005"):
        return "neck"
    if n == "spine.006":
        return "head"
    if n.startswith("pelvis"):
        return "hips"
    if n.startswith("breast"):
        return "chest"
    if n.startswith("cap_bell_front"):
        return "hat_front.003"
    if n.startswith("cap_bell_side"):
        return f"hat_side.{side}.003"
    if n.startswith("cap_front."):
        return f"hat_front.{n.split('.')[-1]}"
    if n.startswith("cap_side."):
        return f"hat_side.{n.split('.')[1]}.{n.split('.')[2]}"
    # limbs: twist halves (".001") fold into their parent segment; fingers fold into the hand
    stem = n.split(".")[0]
    if side is None and n.count(".") >= 2:  # e.g. thigh.L.001
        parts = n.split(".")
        stem, side = parts[0], parts[1]
    if stem in ("thigh", "shin", "foot", "toe", "upper_arm", "forearm", "hand", "shoulder"):
        return f"{stem}.{side}"
    if stem.startswith(("f_", "palm", "thumb")):
        return f"hand.{side}"
    return "head"

# ───────────────────────────── the working copy ─────────────────────────────
dg = bpy.context.evaluated_depsgraph_get()
mesh = bpy.data.meshes.new_from_object(hi.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
lo = bpy.data.objects.new("Joker", mesh)
bpy.context.scene.collection.objects.link(lo)
lo.matrix_world = hi.matrix_world
for vg in hi.vertex_groups:
    lo.vertex_groups.new(name=vg.name)
names = [vg.name for vg in hi.vertex_groups]
tmap = {i: target(n) for i, n in enumerate(names)}
unknown = sorted({n for i, n in enumerate(names) if tmap[i] not in KEEP})
print("unmapped:", unknown[:10])

# merge the 334 groups onto the 31, keep the 4 strongest influences, renormalise
merged = []
for v in mesh.vertices:
    acc = {}
    for g in v.groups:
        t = tmap.get(g.group)
        if t in KEEP and g.weight > 0:
            acc[t] = acc.get(t, 0.0) + g.weight
    top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
    s = sum(w for _, w in top) or 1.0
    merged.append([(n, w / s) for n, w in top] if top else [("hips", 1.0)])
for vg in list(lo.vertex_groups):
    lo.vertex_groups.remove(vg)
groups = {n: lo.vertex_groups.new(name=n) for n in KEEP}
for i, infl in enumerate(merged):
    for n, w in infl:
        groups[n].add([i], w, "REPLACE")
print("weights merged")

# ───────────────────────────── decimate and unwrap ─────────────────────────────
tris_now = sum(len(p.vertices) - 2 for p in mesh.polygons)
dec = lo.modifiers.new("Dec", "DECIMATE")
dec.decimate_type = "COLLAPSE"
dec.ratio = min(1.0, TRIS / tris_now)
dec.use_collapse_triangulate = True
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = lo
lo.select_set(True)
bpy.ops.object.modifier_apply(modifier="Dec")
# a single material slot, smooth shading
lo.data.materials.clear()
for p in lo.data.polygons:
    p.use_smooth = True
print("tris after decimate:", sum(len(p.vertices) - 2 for p in lo.data.polygons))
# decimate can strand weights: re-clean (limit 4, normalise)
bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

# The sculpt's folds (pants, puffed sleeves) defeat any automatic unwrap: Smart UV cut the slim mesh into ~2,800
# islands. Instead keep the artist's own UVMap through the decimation (it survives, seams included) and only repack it
# so islands from different materials no longer share space.
def uv_islands(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv = bm.loops.layers.uv.active
    parent = {f.index: f.index for f in bm.faces}
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    for e in bm.edges:
        if len(e.link_faces) == 2:
            f1, f2 = e.link_faces
            a = {l.vert.index: tuple(round(c, 4) for c in l[uv].uv) for l in f1.loops if l.vert in e.verts}
            b = {l.vert.index: tuple(round(c, 4) for c in l[uv].uv) for l in f2.loops if l.vert in e.verts}
            if a == b:
                parent[find(f1.index)] = find(f2.index)
    n = len({find(i) for i in parent})
    bm.free()
    return n

print("uv layers:", [u.name for u in lo.data.uv_layers], "islands after decimate:", uv_islands(lo))
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, margin_method="FRACTION", margin=0.004)
bpy.ops.object.mode_set(mode="OBJECT")
print("islands after pack:", uv_islands(lo))

# ───────────────────────────── bake: colour + tangent normal ─────────────────────────────
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 4
sc.cycles.use_denoising = False
sc.render.bake.margin = 10
sc.render.bake.margin_type = "EXTEND"
sc.render.bake.use_selected_to_active = True
sc.render.bake.cage_extrusion = 0.02
sc.render.bake.max_ray_distance = 0.06

def new_target(name, color_space, alpha_fill, size=None):
    img = bpy.data.images.new(name, size or TEX, size or TEX, alpha=False)
    img.colorspace_settings.name = color_space
    img.generated_color = alpha_fill
    return img

col_img = new_target("joker_color", "sRGB", (0.1, 0.1, 0.1, 1))
nor_img = new_target("joker_normal", "Non-Color", (0.5, 0.5, 1.0, 1))

mat = bpy.data.materials.new("Joker")
mat.use_nodes = True
nt = mat.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
out = nt.nodes.new("ShaderNodeOutputMaterial")
bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
bsdf.inputs["Roughness"].default_value = 0.62
bsdf.inputs["Metallic"].default_value = 0.0
tex_c = nt.nodes.new("ShaderNodeTexImage"); tex_c.image = col_img
tex_n = nt.nodes.new("ShaderNodeTexImage"); tex_n.image = nor_img
nmap = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
lo.data.materials.append(mat)

def bake(kind, node, **kw):
    nt.nodes.active = node  # the bake writes into the active image node
    bpy.ops.object.select_all(action="DESELECT")
    hi.select_set(True)
    lo.select_set(True)
    bpy.context.view_layer.objects.active = lo
    bpy.ops.object.bake(type=kind, **kw)

hi.hide_viewport = False
hi.hide_render = False
print("baking colour…")
bake("DIFFUSE", tex_c, pass_filter={"COLOR"})
print("baking normal…")
bake("NORMAL", tex_n, normal_space="TANGENT")

# ───────────── bake: occlusion, roughness, metallic, packed into one R/G/B atlas ─────────────
# Without these the whole costume shades as one plastic: silk, velvet, leather and brass all at 0.62.
ao_img = new_target("_ao", "Non-Color", (1, 1, 1, 1), ORM)
ro_img = new_target("_rough", "Non-Color", (0.6, 0.6, 0.6, 1), ORM)
me_img = new_target("_metal", "Non-Color", (0, 0, 0, 1), ORM)
tex_ao = nt.nodes.new("ShaderNodeTexImage"); tex_ao.image = ao_img
tex_ro = nt.nodes.new("ShaderNodeTexImage"); tex_ro.image = ro_img
tex_me = nt.nodes.new("ShaderNodeTexImage"); tex_me.image = me_img


def to_emission(input_name):
    """Cycles has no metallic pass: route each source material's Metallic into an Emission and bake that."""
    saved = []
    for m in hi.data.materials:
        if not m or not m.use_nodes:
            continue
        t = m.node_tree
        pr = next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
        ou = next((n for n in t.nodes if n.type == "OUTPUT_MATERIAL"), None)
        if not pr or not ou or not ou.inputs["Surface"].links:
            continue
        was = ou.inputs["Surface"].links[0].from_socket
        em = t.nodes.new("ShaderNodeEmission")
        sock = pr.inputs[input_name]
        if sock.links:
            t.links.new(sock.links[0].from_socket, em.inputs["Color"])
        else:
            v = float(sock.default_value)
            em.inputs["Color"].default_value = (v, v, v, 1.0)
        t.links.new(em.outputs["Emission"], ou.inputs["Surface"])
        saved.append((t, ou, was, em))
    return saved


def undo_emission(saved):
    for t, ou, was, em in saved:
        t.nodes.remove(em)
        t.links.new(was, ou.inputs["Surface"])


print("baking occlusion…")
# AO reaches 10m by default, so on a 2.2m character every limb shadows every other and the whole costume
# bakes down to mud. Keep it to fold-and-seam scale: this is contact shading, not lighting.
if sc.world is None:
    sc.world = bpy.data.worlds.new("BakeWorld")
sc.world.light_settings.distance = 0.10
sc.cycles.samples = 24          # AO is raytraced; 4 samples is pure noise
bake("AO", tex_ao)
sc.cycles.samples = 4
print("baking roughness…")
bake("ROUGHNESS", tex_ro)
print("baking metallic…")
sv = to_emission("Metallic")
bake("EMIT", tex_me)
undo_emission(sv)

orm_img = new_target("joker_orm", "Non-Color", (1, 0.6, 0, 1), ORM)


def red(img):
    buf = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(buf)
    return buf.reshape(-1, 4)[:, 0]


px = np.ones((ORM * ORM, 4), dtype=np.float32)
px[:, 0], px[:, 1], px[:, 2] = red(ao_img), red(ro_img), red(me_img)
orm_img.pixels.foreach_set(px.ravel())
orm_img.update()
print(f"ORM ao {px[:, 0].mean():.3f} rough {px[:, 1].min():.3f}..{px[:, 1].max():.3f} "
      f"metal {px[:, 2].min():.3f}..{px[:, 2].max():.3f}")

for n in (tex_ao, tex_ro, tex_me):
    nt.nodes.remove(n)
for i in (ao_img, ro_img, me_img):
    bpy.data.images.remove(i)

tex_o = nt.nodes.new("ShaderNodeTexImage"); tex_o.image = orm_img
sep = nt.nodes.new("ShaderNodeSeparateColor")
nt.links.new(tex_o.outputs["Color"], sep.inputs["Color"])
nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
# the exporter reads occlusion off a group node with this exact name, and packs all three into one texture
grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
gnode = nt.nodes.new("ShaderNodeGroup"); gnode.node_tree = grp
nt.links.new(sep.outputs["Red"], gnode.inputs["Occlusion"])

col_img.pack()
nor_img.pack()
orm_img.pack()

# ───────────────────────────── the 31-bone skeleton ─────────────────────────────
ad = bpy.data.armatures.new("JokerRig")
rig = bpy.data.objects.new("JokerRig", ad)
bpy.context.scene.collection.objects.link(rig)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name, head, tail, parent in BONES:
    eb = ad.edit_bones.new(name)
    eb.head, eb.tail = head, tail
    eb.roll = 0.0
    if parent:
        eb.parent = ad.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")
ad.display_type = "OCTAHEDRAL"
lo.parent = rig
mod = lo.modifiers.new("Armature", "ARMATURE")
mod.object = rig

# throw the heavy original away so the saved file stays small
for o in (hi, src):
    if o.name in bpy.data.objects:
        bpy.data.objects.remove(o, do_unlink=True)
for o in [o for o in bpy.data.objects if o not in (lo, rig)]:
    bpy.data.objects.remove(o, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images, bpy.data.node_groups, bpy.data.actions):
    for d in [d for d in coll if d.users == 0]:
        coll.remove(d)
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print("JOKER_LITE_SAVED", OUT)
