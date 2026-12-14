"""
Joker (player) -> web-light character, stage 2: Idle + Walk, previews, GLB export.

  "D:\\New folder\\blender.exe" -b <joker_lite.blend> -P scripts/blender/joker_lite_anim.py -- <out.glb> <preview_dir>

Both clips are keyed on every frame at 24 fps and loop seamlessly (the last key equals the first, so the glTF clip's
duration is exactly one cycle and the mixer wraps without a hold). The character is built facing -Y; the exporter
turns that into glTF's +Z forward. Walk is in place: the game moves the root, and scales the clip's timeScale to the
ground speed so the feet do not skate (WALK_SPEED below is the speed the clip was authored for, in metres per second
at the Blender size of ~2.2 m tall).
"""
import bpy, math, sys, os
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "joker.glb"
PREV = argv[1] if len(argv) > 1 else None
FPS = 24
rig = bpy.data.objects["JokerRig"]
body = bpy.data.objects["Joker"]
bpy.context.scene.render.fps = FPS
for pb in rig.pose.bones:
    pb.rotation_mode = "QUATERNION"
rad = math.radians

REST = {pb.name: pb.bone.matrix_local.to_3x3() for pb in rig.pose.bones}

def rot(name, rx=0.0, ry=0.0, rz=0.0):
    """Pose bone `name` by a rotation given in ARMATURE axes (x right, y back, z up), order Z·Y·X."""
    R = Matrix.Rotation(rz, 3, "Z") @ Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rx, 3, "X")
    M = REST[name]
    rig.pose.bones[name].rotation_quaternion = (M.inverted() @ R @ M).to_quaternion()

def move(name, dx=0.0, dy=0.0, dz=0.0):
    rig.pose.bones[name].location = REST[name].inverted() @ Vector((dx, dy, dz))

def reset():
    for pb in rig.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)

# The two sign conventions that matter. +x rotation moves a DOWN-pointing bone backward and an UP-pointing bone
# forward (the character faces -Y). So: swing_down(a) swings a limb forward by a; lean_up(a) leans a spine/hat bone forward.
swing = lambda a: -a
lean = lambda a: a

def walk_pose(f, n):
    reset()
    phi = 2 * math.pi * f / n
    for side, th in (("L", phi), ("R", phi + math.pi)):
        s, c = math.sin(th), math.cos(th)
        thigh = rad(30) * s                                 # forward angle of the thigh
        knee = rad(7) + rad(44) * max(0.0, math.cos(th - 0.35)) ** 1.4  # the knee folds while the leg swings through
        shin_world = thigh - knee
        rot(f"thigh.{side}", rx=swing(thigh))
        rot(f"shin.{side}", rx=-swing(knee))                # knee flexes backward
        rot(f"foot.{side}", rx=-swing(shin_world) * 0.85 + rad(14) * max(0.0, -s))  # stays flat, pushes off
        rot(f"toe.{side}", rx=rad(20) * max(0.0, -s))
        arm = -rad(19) * s                                  # arms oppose the leg on the same side
        rot(f"upper_arm.{side}", rx=swing(arm), ry=(rad(4) if side == "L" else -rad(4)) * (1 - c * 0.3))
        rot(f"forearm.{side}", rx=swing(rad(16) + rad(12) * max(0.0, arm / rad(19))))
        rot(f"hand.{side}", rx=swing(rad(5) * s * (1 if side == "L" else -1)))
        sg = 1 if side == "L" else -1
        rot(f"shoulder.{side}", ry=sg * rad(2.2) * -c)
    c0, s0 = math.cos(phi), math.sin(phi)
    move("hips", dz=0.032 * math.cos(2 * phi) - 0.012, dx=0.018 * s0)
    rot("hips", rx=lean(rad(4)), ry=rad(3.4) * c0, rz=rad(6) * s0)
    rot("spine", rx=lean(rad(1.5)), rz=-rad(3) * s0)
    rot("chest", rx=lean(rad(2)), ry=-rad(3.4) * c0, rz=-rad(7) * s0 + rad(0))
    rot("neck", rz=rad(2.5) * s0, rx=lean(rad(-2)))
    rot("head", rz=rad(3.5) * s0, ry=rad(1.8) * c0, rx=lean(-rad(2.2) + rad(2.4) * math.cos(2 * phi)))
    # the hat's tips and bells trail the body: three bones deep, each lagging a little more
    for i in (1, 2, 3):
        lag = 0.85 * i
        rot(f"hat_front.{i:03d}", rx=lean(rad(5 + 4 * i) * math.sin(2 * phi - lag) - rad(2 * i)))
        for sd, sg in (("L", 1), ("R", -1)):
            rot(f"hat_side.{sd}.{i:03d}", rx=lean(rad(4 + 3 * i) * math.sin(2 * phi - lag - 0.3)), ry=sg * rad(6 + 5 * i) * math.sin(phi - lag * 0.8))

def idle_pose(f, n):
    reset()
    phi = 2 * math.pi * f / n
    s, c = math.sin(phi), math.cos(phi)
    s2, c2 = math.sin(2 * phi), math.cos(2 * phi)
    move("hips", dz=0.007 * s, dx=0.006 * math.sin(phi + 1.2))
    rot("hips", rx=lean(rad(0.8) * s), ry=rad(1.6) * math.sin(phi + 1.2), rz=rad(1.5) * math.sin(phi + 0.6))
    rot("spine", rx=lean(rad(0.8) * math.sin(phi - 0.4)))
    rot("chest", rx=lean(rad(1.6) * math.sin(phi - 0.7)), ry=-rad(1.4) * math.sin(phi + 1.2), rz=-rad(2) * math.sin(phi + 0.6))
    rot("neck", rz=rad(2) * math.sin(phi - 0.9))
    rot("head", rz=rad(8) * math.sin(phi - 1.1), ry=rad(2.4) * math.sin(phi - 1.6), rx=lean(rad(1.8) * math.sin(2 * phi - 0.5)))
    for side, sg in (("L", 1), ("R", -1)):
        rot(f"shoulder.{side}", ry=sg * rad(1.6) * math.sin(phi - 0.8))
        rot(f"upper_arm.{side}", rx=swing(rad(2.5) * math.sin(phi - 0.5 - (0 if side == "L" else 0.8))), ry=sg * rad(2.5))
        rot(f"forearm.{side}", rx=swing(rad(9) + rad(2.5) * math.sin(phi - 1.0 - (0 if side == "L" else 0.8))))
        rot(f"hand.{side}", rx=swing(rad(4)))
        knee = rad(4) + rad(1.2) * (s if side == "L" else -s)
        rot(f"thigh.{side}", rx=swing(rad(1.5) * (s if side == "L" else -s) + rad(2)))
        rot(f"shin.{side}", rx=-swing(knee))
        rot(f"foot.{side}", rx=swing(-0.0) + rad(2) - rad(1) * s)
    for i in (1, 2, 3):
        lag = 0.7 * i
        rot(f"hat_front.{i:03d}", rx=lean(rad(2 + 1.5 * i) * math.sin(phi - lag)))
        for sd, sg in (("L", 1), ("R", -1)):
            rot(f"hat_side.{sd}.{i:03d}", rx=lean(rad(1.5 + 1.2 * i) * math.sin(phi - lag - 0.4)), ry=sg * rad(3 + 2 * i) * math.sin(phi - lag * 0.8 + (0 if sd == "L" else 0.6)))

def key_action(name, fn, n):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = act
    for f in range(0, n + 1):
        fn(f, n)  # f == n repeats f == 0, closing the loop
        for pb in rig.pose.bones:
            pb.keyframe_insert("rotation_quaternion", frame=f, group=pb.name)
            if pb.name == "hips":
                pb.keyframe_insert("location", frame=f, group=pb.name)
    # Blender 5 stores curves in layered actions: layer > strip > channelbag (one per slot) > fcurves
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in cb.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = "LINEAR"  # a key on every frame: linear is exact and has no overshoot at the wrap
    act.use_frame_range = True
    act.frame_start, act.frame_end = 0, n
    return act

WALK_N, IDLE_N = 32, 96
reset()
key_action("Idle", idle_pose, IDLE_N)
key_action("Walk", walk_pose, WALK_N)
rig.animation_data.action = bpy.data.actions["Walk"]

# stride the clip was authored for: how far the character travels in one walk cycle (two steps)
thigh_len = (Vector(rig.data.bones["thigh.L"].head_local) - Vector(rig.data.bones["foot.L"].head_local)).length
stride = 2 * 2 * thigh_len * math.sin(rad(30)) * 0.93
print("WALK_STRIDE_M", round(stride, 3), "WALK_SPEED_M_S", round(stride / (WALK_N / FPS), 3), "thigh+shin", round(thigh_len, 3))

# ───────────────────────────── previews ─────────────────────────────
if PREV:
    os.makedirs(PREV, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "TEXTURE"
    sc.display.shading.studio_light = "studio.sl"
    sc.display.shading.show_cavity = False
    sc.render.resolution_x, sc.render.resolution_y = 420, 560
    wd = sc.world or bpy.data.worlds.new("W")
    sc.world = wd
    wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (0.2, 0.2, 0.23, 1)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 50
    def shot(tag, yaw, frame, action):
        rig.animation_data.action = bpy.data.actions[action]
        sc.frame_set(frame)
        d = 4.6
        cam.location = Vector((math.sin(yaw) * d, -math.cos(yaw) * d, 1.12))  # yaw 0: from the front (-Y)
        cam.rotation_euler = (math.radians(90), 0, yaw)
        sc.render.filepath = os.path.join(PREV, f"{tag}.png")
        bpy.ops.render.render(write_still=True)
    shot("front_rest", 0.0, 0, "Idle")
    for i, f in enumerate((0, 8, 16, 24)):
        shot(f"walk_side_{i}", math.radians(90), f, "Walk")
    shot("walk_front_8", math.radians(25), 8, "Walk")
    shot("idle_36", math.radians(25), 36, "Idle")
    rig.animation_data.action = bpy.data.actions["Walk"]
    bpy.data.objects.remove(cam, do_unlink=True)

# ───────────────────────────── export ─────────────────────────────
bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
bpy.ops.object.select_all(action="SELECT")
opts = dict(
    filepath=OUT, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
    export_image_format="WEBP", export_texcoords=True, export_normals=True, export_tangents=False,
    export_skins=True, export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
    export_frame_step=1, export_optimize_animation_size=True, export_def_bones=False,
    export_cameras=False, export_lights=False, export_extras=False,
)
try:
    bpy.ops.export_scene.gltf(**opts)
except TypeError as e:  # a property name this Blender does not know: drop it and say which
    print("EXPORT_OPTION_ERROR", e)
    raise
print("JOKER_GLB", OUT, os.path.getsize(OUT))
