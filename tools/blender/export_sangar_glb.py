# Rig + idle-animate + export one themed Sangar bear as a runtime GLB.
# Usage: blender -b -noaudio --python export_sangar_glb.py -- <theme>
# Mirrors the repo's v3 convention: rigid parts parented to bones (no skinning),
# bone names root/spine/chest/neck/head/shoulder*/upArm*/foreArm*/hip*/thigh*/shin*,
# face meshes named eyeL/eyeR/earL/earR so the app's life layer can find them,
# plus a baked 6 s idle loop (breath, head scan, arm sway, root bob).
import bpy, math, sys
from mathutils import Matrix, Vector

D = math.radians
theme = sys.argv[sys.argv.index("--") + 1]
sys.argv = ["build_themed.py", "--", theme]

import os
_here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(_here, "build_sangar.py")).read()
cut = src.index("# ================= SET")
exec(compile(src[:cut], "build_sangar.py", "exec"), {"__name__": "__main__"})
scene = bpy.context.scene

# ---------- rename ears to the life-layer names, tips ride along ----------
ren = {"ear-1": "earL", "ear1": "earR"}
for old, new in ren.items():
    ob = bpy.context.scene.objects.get(old)
    if ob: ob.name = new
for tip_name, ear_name in (("eartip-1", "earL"), ("eartip1", "earR")):
    tip = bpy.context.scene.objects.get(tip_name)
    ear = bpy.context.scene.objects.get(ear_name)
    if tip and ear:
        tip.parent = ear
        tip.matrix_parent_inverse = ear.matrix_world.inverted()

# ---------- blink axis fix: eye local Y must be the vertical ----------
for eye_name in ("eyeL", "eyeR"):
    ob = bpy.context.scene.objects.get(eye_name)
    if ob:
        A = Matrix.Rotation(D(-90), 4, 'X')
        ob.matrix_basis = ob.matrix_basis @ A
        ob.data.transform(Matrix.Rotation(D(90), 4, 'X'))

# ---------- armature (bear space: front = -Y, height ~3.6) ----------
arm_data = bpy.data.armatures.new("rig")
arm = bpy.data.objects.new("rig", arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
BONES = {
    # name: (head, tail, parent)
    "root":      ((0, 0, 0.0), (0, 0, 1.02), None),
    "spine":     ((0, 0, 1.02), (0, -0.02, 1.45), "root"),
    "chest":     ((0, -0.02, 1.45), (0, -0.04, 2.30), "spine"),
    "neck":      ((0, -0.04, 2.30), (0, -0.06, 2.60), "chest"),
    "head":      ((0, -0.06, 2.60), (0, -0.12, 2.95), "neck"),
    "shoulderL": ((-0.30, -0.02, 2.32), (-0.95, 0, 2.36), "chest"),
    "upArmL":    ((-0.95, 0, 2.36), (-1.12, -0.05, 1.72), "shoulderL"),
    "foreArmL":  ((-1.12, -0.05, 1.72), (-1.22, -0.18, 0.95), "upArmL"),
    "shoulderR": ((0.30, -0.02, 2.32), (0.95, 0, 2.36), "chest"),
    "upArmR":    ((0.95, 0, 2.36), (1.12, -0.05, 1.72), "shoulderR"),
    "foreArmR":  ((1.12, -0.05, 1.72), (1.22, -0.18, 0.95), "upArmR"),
    "hipL":      ((-0.20, 0, 1.10), (-0.42, 0, 0.80), "spine"),
    "thighL":    ((-0.42, 0, 0.80), (-0.45, 0, 0.35), "hipL"),
    "shinL":     ((-0.45, 0, 0.35), (-0.47, -0.05, 0.02), "thighL"),
    "hipR":      ((0.20, 0, 1.10), (0.42, 0, 0.80), "spine"),
    "thighR":    ((0.42, 0, 0.80), (0.45, 0, 0.35), "hipR"),
    "shinR":     ((0.45, 0, 0.35), (0.47, -0.05, 0.02), "thighR"),
}
ebones = {}
for name, (head, tail, parent) in BONES.items():
    eb = arm_data.edit_bones.new(name)
    eb.head = head; eb.tail = tail
    ebones[name] = eb
for name, (_, _, parent) in BONES.items():
    if parent: ebones[name].parent = ebones[parent]
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- rigid bone parenting (keep world transform) ----------
def side_of(n, base):
    # build names carry the side as "-1" (left, -X) or "1" (right, +X) right after the base word
    return "L" if n[len(base):].startswith("-1") else "R"

def bone_for(n):
    for base, bone in (("pspike", "shoulder"), ("pauldron_top", "shoulder"), ("pauldron", "shoulder"),
                       ("uarm", "upArm"), ("gauntlet", "foreArm"), ("fist", "foreArm"), ("kclaw", "foreArm"),
                       ("thigh", "thigh"), ("shin", "shin"), ("foot", "shin"), ("fclaw", "shin")):
        if n.startswith(base):
            return bone + side_of(n, base)
    if n.startswith(("rifle", "sword", "hammer")): return "foreArmR"
    if n == "bladeR": return "foreArmR"
    if n == "bladeL": return "foreArmL"
    if n.startswith("katana"): return "chest"
    if n == "pelvis": return "root"
    if n in ("belly", "tail"): return "spine"
    if n.startswith(("chest", "core", "vent", "scar", "spike")): return "chest"
    if n == "neck": return "neck"
    return "head"  # head, brow, muzzle, nose, jaw, fang*, tooth*, eyeL/R, earL/R, mast*

def parent_rigid(obj, bone_name):
    # the repo pipeline's exact method (tools/blender/build_bear_v3.py)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    arm_data.bones.active = arm_data.bones[bone_name]
    bpy.ops.object.parent_set(type='BONE_RELATIVE')

unassigned = []
for ob in list(scene.objects):
    if ob.type != 'MESH' or ob.parent is not None:
        continue
    bone_name = bone_for(ob.name)
    if bone_name not in arm_data.bones:
        unassigned.append(ob.name); continue
    parent_rigid(ob, bone_name)
print("unassigned:", unassigned)

# ---------- idle animation: 180 frames @ 30 fps, closed loop ----------
scene.render.fps = 30
scene.frame_start = 1
scene.frame_end = 180
arm.animation_data_create()
act = bpy.data.actions.new("Sangar_Idle")
arm.animation_data.action = act
pb = arm.pose.bones
for b in pb: b.rotation_mode = 'XYZ'

def key(bone, frame, rot=None, loc=None):
    b = pb[bone]
    if rot is not None:
        b.rotation_euler = rot
        b.keyframe_insert("rotation_euler", frame=frame)
    if loc is not None:
        b.location = loc
        b.keyframe_insert("location", frame=frame)

# root bob (bone local Y points up the bone)
for f, v in ((1, 0.0), (46, 0.022), (91, 0.0), (136, 0.022), (180, 0.0)):
    key("root", f, loc=(0, v, 0))
# breath: two cycles per loop on chest, echo on neck/spine
for f, v in ((1, 0.0), (23, 0.028), (46, 0.0), (68, 0.028), (91, 0.0), (113, 0.028), (136, 0.0), (158, 0.028), (180, 0.0)):
    key("chest", f, rot=(v, 0, 0))
    key("neck", f, rot=(v * 0.4, 0, 0))
# weight sway
for f, v in ((1, -0.012), (46, 0.012), (91, -0.012), (136, 0.012), (180, -0.012)):
    key("spine", f, rot=(0, 0, v))
    key("hipL", f, rot=(0, 0, v * 0.6))
    key("hipR", f, rot=(0, 0, v * 0.6))
# head scan
for f, (ry, rx) in ((1, (-0.10, 0.02)), (55, (0.13, 0.0)), (105, (0.05, 0.05)), (150, (-0.06, 0.01)), (180, (-0.10, 0.02))):
    key("head", f, rot=(rx, ry, 0))
# arm sway, anti-phase; right (weapon) arm a touch livelier
for f, v in ((1, 0.05), (46, -0.04), (91, 0.05), (136, -0.04), (180, 0.05)):
    key("upArmL", f, rot=(v, 0, 0.012))
    key("foreArmL", f, rot=(v * 0.6, 0, 0))
for f, v in ((1, -0.045), (46, 0.05), (91, -0.045), (136, 0.05), (180, -0.045)):
    key("upArmR", f, rot=(v, 0, -0.012))
    key("foreArmR", f, rot=(v * 0.6, 0, 0))
# shoulders follow the arms a little
for f, v in ((1, 0.014), (46, -0.012), (91, 0.014), (136, -0.012), (180, 0.014)):
    key("shoulderL", f, rot=(v, 0, 0))
    key("shoulderR", f, rot=(-v, 0, 0))
for fc in act.fcurves:
    for kp in fc.keyframe_points:
        kp.interpolation = 'BEZIER'

# ---------- normalize: face +Y, height 2.0 (repo convention) ----------
mins = Vector((1e9, 1e9, 1e9)); maxs = Vector((-1e9, -1e9, -1e9))
for o in scene.objects:
    if o.type == 'MESH':
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mins = Vector(map(min, mins, w)); maxs = Vector(map(max, maxs, w))
s = 2.0 / (maxs.z - mins.z)
M = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Diagonal((s, s, s, 1.0))
arm.matrix_world = M @ arm.matrix_world
print(f"theme={theme} scale={s:.4f}")

out = os.path.join(_here, "..", "..", "src", "assets", "models", f"{theme}-sangar.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB',
                          export_animations=True, export_apply=True, export_skins=True)
print("EXPORTED:", out)
