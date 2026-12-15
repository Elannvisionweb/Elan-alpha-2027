"""
Joker (player) -> web-light character, stage 2: Idle / Walk / Run, previews, GLB export.

  "D:\\New folder\\blender.exe" -b asset-src/blender/joker_lite.blend -P scripts/blender/joker_lite_anim.py -- <out.glb> [preview_dir]

The legs are not keyed by hand. Each clip authors where the FOOT is — a contact point that slides backward over
the ground at exactly the clip's own speed, a heel-to-ball roll across the stance, and an arc through the swing —
and a two-bone IK solve puts the thigh and shin wherever they have to be to reach it. The pelvis height is the
tallest the stance leg can hold minus a little sag, so the bounce is the consequence of the leg geometry rather
than a sine laid over it; during a run's flight phase the pelvis follows the ballistic arc its take-off earned.
That is what stops the feet skating: the clip has a true ground speed, printed at the end as WALK_SPEED_M_S /
RUN_SPEED_M_S, and the game sets its own speeds from those (src/explore/world.ts).

The hat's three bone chains are deliberately NOT keyed. They are driven in the browser by a spring chain that
reads the character's real acceleration and turn rate (src/explore/ExploreMode.tsx), so the tips and bells lag,
overshoot and settle against whatever the player actually did instead of replaying a baked wobble.

The character is built facing -Y; the exporter turns that into glTF's +Z forward. Armature axes: x = the
character's left, y = back, z = up. Clips are keyed on every frame and loop seamlessly (the last frame repeats
the first), so the mixer wraps with no hold.
"""
import bpy, math, sys, os
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "joker.glb"
PREV = argv[1] if len(argv) > 1 else None
FPS = 30
rad, deg = math.radians, math.degrees

rig = bpy.data.objects["JokerRig"]
bpy.context.scene.render.fps = FPS
for pb in rig.pose.bones:
    pb.rotation_mode = "QUATERNION"

REST = {pb.name: pb.bone.matrix_local.to_3x3() for pb in rig.pose.bones}
HEAD = {b.name: Vector(b.head_local) for b in rig.data.bones}
TAIL = {b.name: Vector(b.tail_local) for b in rig.data.bones}
HAT = [b.name for b in rig.data.bones if b.name.startswith("hat_")]
KEYED = [pb for pb in rig.pose.bones if pb.name not in HAT]


def rot_m(name, R, base=None):
    """Give bone `name` the ARMATURE-space rotation R. With `base` - the rotation its posed parent already
    carries - R is absolute: the parent's share is divided out, so the bone lands at R whatever is above it."""
    if base is not None:
        R = base.inverted() @ R
    M = REST[name]
    rig.pose.bones[name].rotation_quaternion = (M.inverted() @ R @ M).to_quaternion()


def rot(name, rx=0.0, ry=0.0, rz=0.0):
    """Pose bone `name` by a rotation given in ARMATURE axes, order Z.Y.X, relative to its posed parent."""
    rot_m(name, Matrix.Rotation(rz, 3, "Z") @ Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rx, 3, "X"))


def move(name, dx=0.0, dy=0.0, dz=0.0):
    rig.pose.bones[name].location = REST[name].inverted() @ Vector((dx, dy, dz))


def reset():
    for pb in rig.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)


def cyc(keys):
    """A periodic Catmull-Rom through (phase, value) knots: smooth everywhere, and the loop closes by itself."""
    ks = sorted((p % 1.0, float(v)) for p, v in keys)
    n = len(ks)
    ph = [k[0] for k in ks]
    vs = [k[1] for k in ks]

    def f(t):
        t = t % 1.0
        i = -1
        for j in range(n):
            if ph[j] <= t:
                i = j
            else:
                break
        if i < 0:
            i, p0, p1 = n - 1, ph[n - 1] - 1.0, ph[0]
        else:
            p0 = ph[i]
            p1 = ph[i + 1] if i + 1 < n else ph[0] + 1.0
        u = (t - p0) / (p1 - p0) if p1 > p0 else 0.0
        a, b, c, d = vs[(i - 1) % n], vs[i % n], vs[(i + 1) % n], vs[(i + 2) % n]
        return 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u ** 3)

    return f


def ease(u):
    return u * u * (3 - 2 * u)


# ───────────────────────── the leg, measured off the rig ─────────────────────────
# everything in armature space; "forward" is -y, so fwd(P) = -P.y and up(P) = P.z
HIP0 = HEAD["thigh.L"]
A_LEN = (HEAD["shin.L"] - HEAD["thigh.L"]).length       # thigh
B_LEN = (HEAD["foot.L"] - HEAD["shin.L"]).length        # shin
LEG = A_LEN + B_LEN


def _fwd_angle(a, b):
    """The angle of bone a->b away from straight down, positive forward. Armature axes: forward is -y, up is +z."""
    return math.atan2(-(b.y - a.y), -(b.z - a.z))


# The rest leg is not a straight vertical chain - it already carries a thigh rake and a knee bend, and every
# pose rotation is a delta from that. Measure it, or the solve lands the ankle tens of millimetres adrift.
REST_THIGH_A = _fwd_angle(HEAD["thigh.L"], HEAD["shin.L"])
REST_SHIN_A = _fwd_angle(HEAD["shin.L"], HEAD["foot.L"])
ANK0 = HEAD["foot.L"]                                   # ankle, at rest
BALL0 = HEAD["toe.L"]                                   # the ball of the foot, at rest
TIP0 = TAIL["toe.L"]
PELVIS0 = HEAD["hips"]
FOOT_LEN = -(BALL0.y - ANK0.y)                          # how far forward the ball sits from the ankle



def measure_sole():
    """Where the shoe actually touches: read the sole off the mesh rather than guessing from bone lengths."""
    mesh = next(o for o in bpy.data.objects if o.type == "MESH" and o.find_armature() == rig)
    gi = {vg.name: vg.index for vg in mesh.vertex_groups}
    M, A = mesh.matrix_world, rig.matrix_world.inverted()
    pts, foot_pts = {}, []
    for side in ("L", "R"):
        got = []
        for part in ("foot", "toe"):
            idx = gi.get(f"{part}.{side}")
            if idx is None:
                continue
            for v in mesh.data.vertices:
                if next((g.weight for g in v.groups if g.group == idx), 0.0) > 0.5:
                    got.append((part, A @ (M @ v.co)))
        got.sort(key=lambda t: t[1].z)
        pts[side] = got[: max(48, len(got) // 12)]          # the sole: the lowest slice of the shoe
        if side == "L":
            foot_pts = got
    zs = sorted(q.z for side in pts for _, q in pts[side])
    ground = zs[len(zs) // 50]                               # 2nd percentile, so one stray vertex can't set the floor
    band = [q for part, q in foot_pts if part == "foot" and q.z < ground + 0.012]
    heel = min(-q.y for q in band)
    ball = max(-q.y for q in band)
    return ground, heel, ball, pts


GROUND_U, HEEL_F, BALL_F, SOLE = measure_sole()
ANK_F0, ANK_U0 = -ANK0.y, ANK0.z
print(f"RESTLEG thigh_rake {math.degrees(REST_THIGH_A):+.2f} shin_rake {math.degrees(REST_SHIN_A):+.2f} "
      f"knee {math.degrees(REST_THIGH_A - REST_SHIN_A):+.2f}")
print(f"SOLE ground {GROUND_U:+.4f} heel {HEEL_F:+.4f} ball {BALL_F:+.4f} roll {BALL_F - HEEL_F:.4f}")
print(f"RIG thigh {A_LEN:.3f} shin {B_LEN:.3f} leg {LEG:.3f} ankle_h {ANK_U0:.3f} foot_len {FOOT_LEN:.3f} hip_h {HIP0.z:.3f}")


def solve_leg(side, hip, ank_f, ank_u, pitch_deg, toe_up_deg, abduct=0.0, base=None):
    """Two-bone IK: put the ankle at (ank_f, ank_u) with the hip wherever the pelvis left it, then pitch the foot.

    `pitch_deg` is the foot's angle in ARMATURE space, toe-down positive; `toe_up_deg` lifts the toe off the foot.
    """
    df = ank_f - (-hip.y)
    du = ank_u - hip.z
    d = math.hypot(df, du)
    d = min(max(d, abs(A_LEN - B_LEN) + 1e-4), (A_LEN + B_LEN) * 0.999)
    # the interior knee angle, and how far the thigh leads the hip->ankle line
    cosk = (A_LEN * A_LEN + B_LEN * B_LEN - d * d) / (2 * A_LEN * B_LEN)
    flex = math.pi - math.acos(max(-1.0, min(1.0, cosk)))
    cosa = (A_LEN * A_LEN + d * d - B_LEN * B_LEN) / (2 * A_LEN * d)
    alpha = math.acos(max(-1.0, min(1.0, cosa)))
    line = math.atan2(df, -du)            # 0 = straight down, + = forward
    thigh_abs = line + alpha              # the knee breaks forward
    shin_abs = thigh_abs - flex
    # +rx swings a downward bone backwards, so the delta onto an absolute angle is (rest - wanted)
    rx_t = REST_THIGH_A - thigh_abs
    rx_s = REST_SHIN_A - shin_abs
    # Every angle here is absolute in armature space, so the pelvis's lean, roll and yaw - which the thigh
    # inherits - are divided back out. Left in, they tip the whole leg and drive the foot through the floor.
    ab = Matrix.Rotation(abduct, 3, "Y")
    m_t = ab @ Matrix.Rotation(rx_t, 3, "X")
    m_s = ab @ Matrix.Rotation(rx_s, 3, "X")
    m_f = ab @ Matrix.Rotation(rad(pitch_deg), 3, "X")
    rot_m(f"thigh.{side}", m_t, base)
    rot_m(f"shin.{side}", m_s, m_t)
    rot_m(f"foot.{side}", m_f, m_s)
    rot_m(f"toe.{side}", ab @ Matrix.Rotation(rad(pitch_deg - toe_up_deg), 3, "X"), m_f)
    return thigh_abs, flex


# ───────────────────────── the foot's path over one cycle ─────────────────────────
class Gait:
    def __init__(self, key, stride, stance, clear, pitch_keys, roll_keys, sag_keys, swing_peak):
        self.key = key
        self.S = stride            # how far the body travels in one cycle, in armature units
        self.st = stance           # fraction of the cycle this foot is on the ground
        self.clear = clear         # how high the ankle arcs through the swing
        # clamped, not periodic: these only describe the stance window, so a wrapping curve would
        # build its end tangents across the empty swing span and overshoot badly at heel strike
        self.pitch = ramp(pitch_keys)
        self.roll = ramp(roll_keys)
        self.sag = cyc(sag_keys)
        self.peak = swing_peak


def stance_ankle(g, ts):
    """ts 0..1 across the stance. Returns (ankle_f, ankle_u, pitch_deg, toe_up_deg)."""
    pitch = g.pitch(ts * g.st)
    roll = g.roll(ts * g.st)
    th = rad(pitch)
    # the point under the foot that is actually touching, rolling heel -> ball, and sliding backward at
    # exactly the ground speed so the contact never skates
    piv_f = HEEL_F + (BALL_F - HEEL_F) * roll
    contact_f = (g.S * g.st - (BALL_F - HEEL_F)) / 2 + (BALL_F - HEEL_F) * roll - g.S * ts * g.st
    # the ankle, carried by the foot as it rotates about that contact point
    vf, vu = ANK_F0 - piv_f, ANK_U0 - GROUND_U
    c, s = math.cos(th), math.sin(th)
    af = contact_f + (vf * c + vu * s)
    au = GROUND_U + (-vf * s + vu * c)
    return af, au, pitch, max(0.0, pitch)


def ramp(keys):
    """A non-periodic Catmull-Rom through (u, value) knots, clamped at both ends."""
    ks = sorted((float(u), float(v)) for u, v in keys)
    xs = [k[0] for k in ks]
    vs = [k[1] for k in ks]
    n = len(ks)

    def f(u):
        if u <= xs[0]:
            return vs[0]
        if u >= xs[-1]:
            return vs[-1]
        i = 0
        while i + 1 < n and xs[i + 1] <= u:
            i += 1
        t = (u - xs[i]) / (xs[i + 1] - xs[i])
        a, b, c, d = vs[max(i - 1, 0)], vs[i], vs[i + 1], vs[min(i + 2, n - 1)]
        return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)

    return f


# how the foot turns over through the swing: past the strike angle for ground clearance, then settling onto it
SWING_PITCH = ramp([(0.0, 0.0), (0.22, 0.92), (0.45, 1.22), (0.75, 1.12), (1.0, 1.0)])


def foot_at(g, p):
    """p is this leg's own phase: 0 = heel strike, g.st = toe off. Returns (ankle_f, ankle_u, pitch, toe_up)."""
    p = p % 1.0
    if p < g.st:
        return stance_ankle(g, p / g.st)
    s = (p - g.st) / (1.0 - g.st)
    f0, u0, pitch0, toe0 = stance_ankle(g, 1.0)
    f1, u1, strike, _ = stance_ankle(g, 0.0)
    umid = ANK_U0 + g.clear
    f = f0 + (f1 - f0) * ease(ease(s))
    if s < g.peak:
        u = u0 + (umid - u0) * ease(s / g.peak)
    else:
        u = umid + (u1 - umid) * ease((s - g.peak) / (1 - g.peak))
    pitch = pitch0 + (strike - pitch0) * SWING_PITCH(s)
    toe = toe0 * max(0.0, 1.0 - s / 0.3)
    return f, u, pitch, toe


# ───────────────────────── pelvis height: the tallest the stance leg can hold ─────────────────────────
REACH = 0.985
REACH_MAX = (A_LEN + B_LEN) * 0.995    # the hard limit: past this the knee is locked and the ankle falls short


def hip_track(g, n):
    """Per-frame pelvis height. Over a stance it is the leg's reach less a sag; over a flight it is ballistic."""
    want, ceil = [None] * n, [None] * n
    for i in range(n):
        t = i / n
        best, sag = None, 0.0
        for off in (0.0, 0.5):
            p = (t + off) % 1.0
            if p >= g.st:
                continue
            af, au, _, _ = foot_at(g, p)
            df = af - (-HIP0.y)
            lim = (REACH * LEG) ** 2 - df * df
            h = au + (math.sqrt(lim) if lim > 0 else 0.2 * LEG)
            best = h if best is None else min(best, h)
            sag = max(sag, g.sag(p / g.st))
        ceil[i] = best
        want[i] = None if best is None else best - sag
    if any(w is None for w in want):
        # a gap is a flight phase: fit y0 + s0·k + c·k² — the arc the take-off actually earned
        for i in range(n):
            if want[i] is not None:
                continue
            lo = i
            while want[lo % n] is None:
                lo -= 1
            hi = i
            while want[hi % n] is None:
                hi += 1
            y0, y1 = want[lo % n], want[hi % n]
            s0 = y0 - want[(lo - 1) % n]
            span = hi - lo
            c = (y1 - y0 - s0 * span) / (span * span)
            want[i] = y0 + s0 * (i - lo) + c * (i - lo) ** 2
    # the reach ceiling has a corner wherever support changes feet: round it off
    for _ in range(3):
        want = [(want[(i - 1) % n] + 2 * want[i] + want[(i + 1) % n]) / 4 for i in range(n)]
    # smoothing lifts the pelvis exactly where the ceiling dips — at heel strike, the longest reach of the
    # stride. Left alone the leg comes up short and the foot lands through the floor, so clamp it back down.
    return [w if ceil[i] is None else min(w, ceil[i]) for i, w in enumerate(want)]


# ───────────────────────── the two gaits ─────────────────────────
WALK_N, RUN_N, IDLE_N = 25, 19, 96

WALK = Gait(
    key="walk", stride=1.46 * LEG, stance=0.62, clear=0.055 * LEG, swing_peak=0.46,
    # foot pitch across the WHOLE cycle's stance window, toe-down positive: heel strike, flat, roll onto the ball
    pitch_keys=[(0.0, -13.0), (0.09, -2.0), (0.22, 0.5), (0.40, 1.5), (0.52, 10.0), (0.595, 27.0), (0.62, 30.0)],
    # where under the foot the weight is: 0 = heel, 1 = ball
    roll_keys=[(0.0, 0.0), (0.08, 0.26), (0.30, 0.52), (0.48, 0.78), (0.60, 0.99), (0.62, 1.0)],
    # how far the knee lets the pelvis down: deepest just after the weight lands
    sag_keys=[(0.0, 0.012), (0.17, 0.040), (0.45, 0.018), (0.80, 0.012), (0.999, 0.012)],
)
RUN = Gait(
    key="run", stride=3.30 * LEG, stance=0.34, clear=0.17 * LEG, swing_peak=0.40,
    pitch_keys=[(0.0, -4.0), (0.06, 4.0), (0.16, 6.0), (0.26, 20.0), (0.325, 36.0), (0.34, 38.0)],
    roll_keys=[(0.0, 0.18), (0.07, 0.42), (0.18, 0.66), (0.29, 0.94), (0.34, 1.0)],
    sag_keys=[(0.0, 0.035), (0.14, 0.105), (0.30, 0.050), (0.999, 0.035)],
)
HIP_TRACK = {}

# the clip's own ground speed: stride per cycle, which is what stops the feet skating in the game
WALK_SPEED = WALK.S / (WALK_N / FPS)
RUN_SPEED = RUN.S / (RUN_N / FPS)


class Look:
    """Everything above the hips, as curves on the cycle phase (0 = left heel strike)."""

    def __init__(self, **kw):
        self.__dict__.update(kw)


# The rig's arms rest in an A-pose, about 30 degrees out from the side; walked like that he reads as a wind-up
# toy. `arm_in` brings them down to hang by the body (arms are held a little out by the sleeves, never pinned),
# `arm_cross` carries the forward swing in towards the middle and `arm_flare` lets the back swing open a touch, as
# a real arm swings on a slant. The forearm and hand follow the upper arm a beat late (`fore_lag`, `hand_lag`, as
# fractions of the cycle): it is that follow-through, the arm as a loose chain, that stops the swing looking keyed.
WALK_LOOK = Look(
    lean=3.2, sway=0.034 * LEG, pelvis_yaw=6.0, pelvis_roll=4.2, chest_yaw=9.0, chest_roll=-2.6,
    arm_back=27.0, arm_fwd=29.0, elbow=15.0, elbow_swing=19.0, arm_in=18.0, arm_cross=4.0, arm_flare=3.0,
    fore_lag=0.06, hand_lag=0.11, shoulder_rise=2.8, shoulder_swing=3.5,
    head_yaw=0.55, head_bob=1.6, hand=8.0,
)
RUN_LOOK = Look(
    lean=13.0, sway=0.026 * LEG, pelvis_yaw=8.5, pelvis_roll=5.0, chest_yaw=13.0, chest_roll=-3.4,
    arm_back=38.0, arm_fwd=40.0, elbow=76.0, elbow_swing=26.0, arm_in=12.0, arm_cross=9.0, arm_flare=3.0,
    fore_lag=0.05, hand_lag=0.09, shoulder_rise=4.4, shoulder_swing=5.0,
    head_yaw=0.45, head_bob=2.4, hand=10.0,
)

SWAY = cyc([(0.05, 0.0), (0.30, 1.0), (0.55, 0.0), (0.80, -1.0)])
PYAW = cyc([(0.0, -1.0), (0.25, 0.0), (0.5, 1.0), (0.75, 0.0)])
PROLL = cyc([(0.30, -1.0), (0.55, 0.0), (0.80, 1.0), (0.05, 0.0)])
ARM = cyc([(0.0, -1.0), (0.26, 0.0), (0.52, 1.0), (0.78, 0.0)])
BOB2 = cyc([(0.0, 1.0), (0.25, -1.0), (0.5, 1.0), (0.75, -1.0)])


def pose_gait(f, n, g, L):
    reset()
    t = f / n
    yaw = PYAW(t)
    roll = PROLL(t)
    dz = HIP_TRACK[g.key][f % n] - HIP0.z
    dx = L.sway * SWAY(t)
    p_yaw = rad(L.pelvis_yaw) * yaw        # + = the character's left hip goes back, so this leads with the forward leg
    p_roll = rad(L.pelvis_roll) * roll     # + = the left side drops, which is the side that is swinging
    p_lean = rad(L.lean * 0.45)
    R = Matrix.Rotation(p_yaw, 3, "Z") @ Matrix.Rotation(p_roll, 3, "Y") @ Matrix.Rotation(p_lean, 3, "X")

    def hip_of(side, dz):
        return PELVIS0 + Vector((dx, 0.0, dz)) + R @ (HEAD[f"thigh.{side}"] - PELVIS0)

    # The pelvis can only ride as high as the planted legs can hold it. The height track is built from an
    # unrotated pelvis, so yaw, roll and lean shift the hip joints a centimetre or two and can put a target
    # out of range - and an out-of-range target is a foot through the floor. Settle onto what the legs reach.
    for _ in range(4):
        over = 0.0
        for side, ph in (("L", 0.0), ("R", 0.5)):
            p = (t + ph) % 1.0
            if p >= g.st:
                continue
            af, au, _, _ = foot_at(g, p)
            hip = hip_of(side, dz)
            over = max(over, math.hypot(af - (-hip.y), au - hip.z) - REACH_MAX)
        if over < 2e-4:
            break
        dz -= over
    move("hips", dx=dx, dz=dz)
    rot("hips", rx=p_lean, ry=p_roll, rz=p_yaw)
    off = Vector((dx, 0.0, dz))

    for side, ph in (("L", 0.0), ("R", 0.5)):
        p = (t + ph) % 1.0
        af, au, pitch, toe = foot_at(g, p)
        hip = hip_of(side, dz)
        planted = 1.0 if p < g.st else 0.25
        # the pelvis slides over the planted foot, so the leg has to lean out to leave the foot where it is
        lat = (hip.x - HEAD[f"thigh.{side}"].x) * planted
        solve_leg(side, hip, af, au, pitch, toe, abduct=math.asin(max(-0.6, min(0.6, lat / LEG))) * 0.9, base=R)

    # the torso winds against the pelvis, and the head undoes nearly all of it so the gaze stays level
    rot("spine", rx=rad(L.lean * 0.30), ry=-rad(L.chest_roll * 0.4) * roll, rz=-rad(L.chest_yaw * 0.35) * yaw)
    rot("chest", rx=rad(L.lean * 0.25), ry=rad(L.chest_roll) * roll, rz=-rad(L.chest_yaw) * yaw)
    rot("neck", rx=-rad(L.lean * 0.50), rz=rad(L.chest_yaw * 0.25) * yaw)
    rot("head", rx=-rad(L.lean * 0.42) + rad(L.head_bob) * BOB2(t),
        ry=-rad((L.pelvis_roll + L.chest_roll) * 0.8) * roll,
        rz=rad(L.chest_yaw * L.head_yaw) * yaw)

    for side, sg in (("L", 1.0), ("R", -1.0)):
        ta = t if side == "L" else (t + 0.5) % 1.0
        a = ARM(ta)                                       # -1 = the arm is back, +1 = forward
        a_fore = ARM(ta - L.fore_lag)
        a_hand = ARM(ta - L.hand_lag)
        fwd = rad(L.arm_fwd) * max(a, 0.0) + rad(L.arm_back) * min(a, 0.0)
        # the shoulder rides up with the forward swing and rolls with it (the clavicle leads the arm)
        rot(f"shoulder.{side}", ry=-sg * rad(L.shoulder_rise) * a, rx=-rad(L.shoulder_swing) * a)
        # ry = +sg*x brings the arm in towards the body (armature y is back, so this is adduction)
        inward = rad(L.arm_in) + rad(L.arm_cross) * max(a, 0.0) - rad(L.arm_flare) * max(-a, 0.0)
        rot(f"upper_arm.{side}", rx=-fwd, ry=sg * inward)
        rot(f"forearm.{side}", rx=-(rad(L.elbow) + rad(L.elbow_swing) * max(a_fore, 0.0)))
        rot(f"hand.{side}", rx=-rad(L.hand) * (0.5 + 0.5 * a_hand))


# ───────────────────────── idle: both feet planted, the weight rocking between them ─────────────────────────
IDLE_SWAY = cyc([(0.0, 0.0), (0.25, 1.0), (0.5, 0.15), (0.75, -1.0)])
BREATH = cyc([(0.0, 0.0), (0.22, 1.0), (0.5, 0.1), (0.72, 0.85), (0.9, 0.2)])
DRIFT = cyc([(0.0, 0.2), (0.3, 1.0), (0.62, -0.6), (0.85, -0.9)])
IDLE_FOOT = {"L": (0.045, 0.030), "R": (-0.040, -0.035)}  # (forward, outward) from rest, so he stands easy


def pose_idle(f, n):
    reset()
    t = f / n
    sway = IDLE_SWAY(t)
    br = BREATH(t)
    dx = 0.022 * LEG * sway
    # the weight settles a little onto whichever leg has it, and the chest lifts with the breath
    dz = -0.012 * LEG * (0.55 + 0.45 * abs(sway)) + 0.004 * LEG * br
    p_roll = rad(2.6) * sway
    p_yaw = rad(1.4) * DRIFT(t)
    move("hips", dx=dx, dz=dz)
    rot("hips", rx=rad(1.6), ry=p_roll, rz=p_yaw)
    R = Matrix.Rotation(p_yaw, 3, "Z") @ Matrix.Rotation(p_roll, 3, "Y") @ Matrix.Rotation(rad(1.6), 3, "X")
    off = Vector((dx, 0.0, dz))
    for side in ("L", "R"):
        df, dlat = IDLE_FOOT[side]
        hip = PELVIS0 + off + R @ (HEAD[f"thigh.{side}"] - PELVIS0)
        lat = hip.x - HEAD[f"thigh.{side}"].x - dlat
        solve_leg(side, hip, ANK_F0 + df, ANK_U0, 0.0, 0.0,
                  abduct=math.asin(max(-0.6, min(0.6, lat / LEG))) * 0.9, base=R)
    rot("spine", rx=rad(1.0) - rad(1.1) * br, rz=-rad(1.2) * DRIFT(t))
    rot("chest", rx=rad(0.6) - rad(2.2) * br, ry=-rad(1.7) * sway, rz=rad(2.4) * DRIFT(t))
    rot("neck", rx=-rad(1.2) + rad(0.9) * br, rz=-rad(1.6) * DRIFT(t))
    rot("head", rx=rad(1.4) * DRIFT((t + 0.3) % 1.0) - rad(0.8) * br, ry=rad(2.2) * sway,
        rz=rad(7.0) * DRIFT((t + 0.12) % 1.0))
    for side, sg in (("L", 1.0), ("R", -1.0)):
        d = DRIFT((t + (0.0 if side == "L" else 0.18)) % 1.0)
        rot(f"shoulder.{side}", ry=-sg * rad(1.3) * (0.4 * d + 0.6 * br))
        # hanging by his sides (the rig rests in an A-pose), a little looser on the side the weight is off
        rot(f"upper_arm.{side}", rx=-rad(2.0) * d - rad(1.4) * br, ry=sg * rad(19.0) - sg * rad(1.2) * sway)
        rot(f"forearm.{side}", rx=-(rad(11.0) + rad(2.6) * d))
        rot(f"hand.{side}", rx=-rad(5.0) - rad(2.0) * d)


# ───────────────────────── keying ─────────────────────────
def key_action(name, fn, n):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = act
    for f in range(0, n + 1):
        fn(f, n)  # f == n repeats f == 0, closing the loop
        for pb in KEYED:
            pb.keyframe_insert("rotation_quaternion", frame=f, group=pb.name)
            if pb.name == "hips":
                pb.keyframe_insert("location", frame=f, group=pb.name)
    # Blender 5 keeps curves in layered actions: layer > strip > channelbag (one per slot) > fcurves
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in cb.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = "LINEAR"  # a key on every frame: linear is exact and cannot overshoot the wrap
    act.use_frame_range = True
    act.frame_start, act.frame_end = 0, n
    return act


def audit(name, fn, g, n):
    """Pose every frame and read the real sole back off the rig: does it touch, and does the planted foot slide?"""
    low, track = [], {"L": [], "R": []}
    for f in range(n):
        fn(f, n)
        bpy.context.view_layer.update()
        frame_low = None
        for side in ("L", "R"):
            best = None
            for part, P in SOLE[side]:
                pb = rig.pose.bones[f"{part}.{side}"]
                q = pb.matrix @ pb.bone.matrix_local.inverted() @ P
                if best is None or q.z < best.z:
                    best = q
            track[side].append(best)
            if frame_low is None or best.z < frame_low[0]:
                frame_low = (best.z, side)
        low.append(frame_low)
    deep = min(range(n), key=lambda i: low[i][0])
    off = 0.0 if low[deep][1] == "L" else 0.5
    msg = (f"AUDIT {name} ground {min(low)[0]:+.4f}..{max(low)[0]:+.4f}"
           f"  deepest f{deep} {low[deep][1]} legphase {(deep / n + off) % 1.0:.2f}"
           f"{' stance' if g is None or (deep / n + off) % 1.0 < g.st else ' swing'}")
    if g is not None:
        slips = []
        for side, so in (("L", 0.0), ("R", 0.5)):
            for f in range(n):
                p0, p1 = (f / n + so) % 1.0, ((f + 1) / n + so) % 1.0
                if p0 < g.st and p1 < g.st and p1 > p0:     # both frames inside the same stance
                    slips.append(abs((-track[side][(f + 1) % n].y) - (-track[side][f].y) + g.S / n))
        slips.sort()
        msg += (f"  planted slip median {slips[len(slips) // 2] * 1000:.1f}mm"
                f"  worst {slips[-1] * 1000:.1f}mm  of {g.S / n * 1000:.0f}mm/frame  (n={len(slips)})")
    if g is not None:
        fn(deep, n)
        bpy.context.view_layer.update()
        side = low[deep][1]
        lp = (deep / n + off) % 1.0
        want = foot_at(g, lp)
        fb = rig.pose.bones[f"foot.{side}"]
        got = fb.matrix.translation
        axis = (fb.matrix @ fb.bone.matrix_local.inverted()).to_3x3() @ Vector((0, -1, 0))
        print(f"   f{deep} {side} p{lp:.2f}: want ankle fwd {want[0]:+.4f} u {want[1]:+.4f} pitch {want[2]:+.1f}"
              f"  |  got fwd {-got.y:+.4f} u {got.z:+.4f} pitch "
              f"{math.degrees(math.atan2(-axis.z, math.hypot(axis.x, axis.y))):+.1f}"
              f"  |  sole {low[deep][0]:+.4f} vs rest {GROUND_U:+.4f}")
        th = rig.pose.bones[f"thigh.{side}"].matrix.translation
        print(f"      hip real fwd {-th.y:+.4f} u {th.z:+.4f}  need "
              f"{math.hypot(want[0] - (-th.y), want[1] - th.z):.4f} of {REACH_MAX:.4f}"
              f"  parent(thigh)={rig.data.bones[f'thigh.{side}'].parent.name if rig.data.bones[f'thigh.{side}'].parent else None}")
    print(msg)


def ik_check():
    """solve_leg on its own, with the pelvis left at rest: does the ankle land where it was asked to?"""
    for tf, tu, pit in ((ANK_F0, ANK_U0, 0.0), (ANK_F0 + 0.35, ANK_U0, -8.0),
                        (ANK_F0 + 0.48, ANK_U0, -4.0), (ANK_F0 - 0.30, ANK_U0 + 0.05, 30.0)):
        reset()
        solve_leg("L", HIP0, tf, tu, pit, 0.0)
        bpy.context.view_layer.update()
        q = rig.pose.bones["foot.L"].matrix.translation
        print(f"IKCHECK want {tf:+.4f},{tu:+.4f}  got {-q.y:+.4f},{q.z:+.4f}  "
              f"err {(-q.y) - tf:+.4f},{q.z - tu:+.4f}")
    reset()


ik_check()

HIP_TRACK["walk"] = hip_track(WALK, WALK_N)
HIP_TRACK["run"] = hip_track(RUN, RUN_N)
reset()
key_action("Idle", pose_idle, IDLE_N)
key_action("Walk", lambda f, n: pose_gait(f, n, WALK, WALK_LOOK), WALK_N)
key_action("Run", lambda f, n: pose_gait(f, n, RUN, RUN_LOOK), RUN_N)
rig.animation_data.action = bpy.data.actions["Walk"]

audit("Walk", lambda f, n: pose_gait(f, n, WALK, WALK_LOOK), WALK, WALK_N)
audit("Run", lambda f, n: pose_gait(f, n, RUN, RUN_LOOK), RUN, RUN_N)
audit("Idle", pose_idle, None, IDLE_N)
reset()

for nm, g, tr in (("WALK", WALK, HIP_TRACK["walk"]), ("RUN", RUN, HIP_TRACK["run"])):
    print(f"{nm}_SPEED_M_S {g.S / ((WALK_N if nm == 'WALK' else RUN_N) / FPS):.4f}  stride {g.S:.3f} ({g.S / LEG:.2f} legs)"
          f"  hip {min(tr):.3f}..{max(tr):.3f} (rest {HIP0.z:.3f}, drop {HIP0.z - min(tr):.3f}, travel {max(tr) - min(tr):.3f})")
print(f"GAME_CONSTANTS walkStride {WALK.S:.4f} walkFrames {WALK_N} runStride {RUN.S:.4f} runFrames {RUN_N} fps {FPS}")
print(f"HAT_BONES_LEFT_FREE {len(HAT)} {HAT}")

# ───────────────────────── previews ─────────────────────────
if PREV:
    os.makedirs(PREV, exist_ok=True)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "TEXTURE"
    sc.display.shading.studio_light = "studio.sl"
    sc.display.shading.show_cavity = False
    sc.render.resolution_x, sc.render.resolution_y = 380, 520
    wd = sc.world or bpy.data.worlds.new("W")
    sc.world = wd
    wd.use_nodes = True
    wd.node_tree.nodes["Background"].inputs[0].default_value = (0.22, 0.22, 0.25, 1)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 55
    gm = bpy.data.meshes.new("Ground")
    gm.from_pydata([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new("Ground", gm)
    sc.collection.objects.link(ground)

    def shot(tag, yaw, frame, action, d=5.0, h=1.15):
        rig.animation_data.action = bpy.data.actions[action]
        sc.frame_set(frame)
        cam.location = Vector((math.sin(yaw) * d, -math.cos(yaw) * d, h))  # yaw 0: from the front (-Y)
        cam.rotation_euler = (math.radians(90), 0, yaw)
        sc.render.filepath = os.path.join(PREV, f"{tag}.png")
        bpy.ops.render.render(write_still=True)

    side = math.radians(90)
    for i in range(8):
        shot(f"walk_{i}", side, round(i * WALK_N / 8), "Walk")
    for i in range(6):
        shot(f"run_{i}", side, round(i * RUN_N / 6), "Run")
    shot("walk_q", math.radians(32), round(WALK_N * 0.25), "Walk")
    shot("run_q", math.radians(32), round(RUN_N * 0.2), "Run")
    shot("idle_a", math.radians(20), 0, "Idle")
    shot("idle_b", math.radians(20), IDLE_N // 3, "Idle")
    # from behind and in front, where a third-person camera sees the arms' spread
    for i in range(4):
        shot(f"walk_back_{i}", math.radians(180), round(i * WALK_N / 4), "Walk")
        shot(f"run_back_{i}", math.radians(180), round(i * RUN_N / 4), "Run")
    shot("walk_front", 0.0, round(WALK_N * 0.25), "Walk")
    shot("idle_back", math.radians(180), 0, "Idle")
    rig.animation_data.action = bpy.data.actions["Walk"]
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(ground, do_unlink=True)

# ───────────────────────── export ─────────────────────────
if bpy.context.object and bpy.context.object.mode != "OBJECT":
    bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.select_all(action="SELECT")
opts = dict(
    filepath=OUT, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
    export_image_format="WEBP", export_texcoords=True, export_normals=True, export_tangents=True,
    export_skins=True, export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
    export_frame_step=1, export_optimize_animation_size=False, export_def_bones=False,
    export_cameras=False, export_lights=False, export_extras=False,
)
try:
    bpy.ops.export_scene.gltf(**opts)
except TypeError as e:  # a property name this Blender does not know: say which, then give up
    print("EXPORT_OPTION_ERROR", e)
    raise
print("JOKER_GLB", OUT, os.path.getsize(OUT))
