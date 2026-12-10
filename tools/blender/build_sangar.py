"""SANGAR refits — a fiercer take on the four sentinel frames (Blender 4.0).

One predator-proportioned bear design (lowered head, fangs, clawed hands and
feet, claw-scarred chest plate, spiked pauldrons) skinned four ways to match
the existing units: warbear (olive plate, cyan glow, rifle + antenna mast),
frost (ice palette, crystal spines, planted frost greatsword), shadow (black
plate, violet energy blades + crossed back katanas), titan (bronze plate,
double pauldrons, war hammer).

Usage:
  blender -b -noaudio --python build_sangar.py -- <warbear|frost|shadow|titan>
Then export_sangar_glb.py produces the runtime GLB in src/assets/models/.
"""

# BERUANG SANGAR x4 — brader's fierce bear design in the 4 protobear themes.
# Usage: blender -b -noaudio --python build_themed.py -- <theme>
import bpy, math, os, sys
from mathutils import Vector

THEME_NAME = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "warbear"
OUT = f"sangar_{THEME_NAME}.png"  # preview render, written to the current directory

THEMES = {
    "warbear": dict(
        fur=(0.105, 0.078, 0.052), fur2=(0.125, 0.095, 0.062),
        armor=(0.135, 0.145, 0.115), armor_met=0.62, armor2=(0.05, 0.052, 0.045),
        muzzle=(0.24, 0.17, 0.115), scar=(0.28, 0.03, 0.02),
        glow=(0.15, 0.75, 1.0), glow_str=1.9, eye=(0.2, 0.85, 1.0), eye_str=2.2,
        key=(1.0, 0.6, 0.32), rim=(0.25, 0.75, 1.0),
        spike="steel", p_scale=1.0, weapon="rifle"),
    "frost": dict(
        fur=(0.38, 0.46, 0.60), fur2=(0.30, 0.37, 0.50),
        armor=(0.26, 0.40, 0.60), armor_met=0.45, armor2=(0.12, 0.17, 0.27),
        muzzle=(0.50, 0.57, 0.68), scar=(0.10, 0.14, 0.22),
        glow=(0.45, 0.80, 1.0), glow_str=1.9, eye=(0.55, 0.88, 1.0), eye_str=2.2,
        key=(0.72, 0.86, 1.0), rim=(1.0, 0.62, 0.30),
        spike="crystal", p_scale=1.0, weapon="greatsword"),
    "shadow": dict(
        fur=(0.030, 0.027, 0.034), fur2=(0.038, 0.034, 0.044),
        armor=(0.032, 0.030, 0.042), armor_met=0.7, armor2=(0.014, 0.013, 0.020),
        muzzle=(0.055, 0.048, 0.055), scar=(0.10, 0.02, 0.14),
        glow=(0.58, 0.25, 1.0), glow_str=2.0, eye=(0.66, 0.36, 1.0), eye_str=2.4,
        key=(1.0, 0.6, 0.32), rim=(0.25, 0.75, 1.0),
        spike="steel_dark", p_scale=0.94, weapon="dualblade"),
    "titan": dict(
        fur=(0.20, 0.125, 0.058), fur2=(0.235, 0.15, 0.07),
        armor=(0.30, 0.19, 0.082), armor_met=0.82, armor2=(0.155, 0.10, 0.045),
        muzzle=(0.38, 0.26, 0.135), scar=(0.30, 0.05, 0.02),
        glow=(1.0, 0.42, 0.05), glow_str=1.9, eye=(1.0, 0.5, 0.08), eye_str=2.2,
        key=(1.0, 0.6, 0.32), rim=(0.25, 0.75, 1.0),
        spike="steel", p_scale=1.24, weapon="hammer"),
}
T = THEMES[THEME_NAME]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, color, metallic=0.0, rough=0.6, emission=None, estr=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = estr
    return m

FUR    = mat("fur", T["fur"], 0.05, 0.92)
FUR2   = mat("fur2", T["fur2"], 0.05, 0.95)
ARMOR  = mat("armor", T["armor"], T["armor_met"], 0.55)
ARMOR2 = mat("armor2", T["armor2"], 0.85, 0.45)
STEEL  = mat("steel", (0.42, 0.45, 0.48), 0.95, 0.22)
STEELD = mat("steel_dark", (0.10, 0.10, 0.13), 0.9, 0.3)
CRYSTAL= mat("crystal", (0.55, 0.78, 0.95), 0.1, 0.25, emission=(0.4, 0.7, 1.0), estr=0.5)
MUZZLE = mat("muzzle", T["muzzle"], 0.0, 0.85)
BONE   = mat("bone", (0.72, 0.66, 0.56), 0.05, 0.5)
GLOW   = mat("glow", (0.0, 0.0, 0.0), 0.0, 0.4, emission=T["glow"], estr=T["glow_str"])
GLOWEYE= mat("eye", (0.0, 0.0, 0.0), 0.0, 0.4, emission=T["eye"], estr=T["eye_str"])
SCAR   = mat("scar", T["scar"], 0.1, 0.7)
GROUND = mat("ground", (0.012, 0.012, 0.016), 0.3, 0.9)
SPIKE  = {"steel": STEEL, "crystal": CRYSTAL, "steel_dark": STEELD}[T["spike"]]
PS = T["p_scale"]

def _finish(ob, material, bevel=0.0):
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = ob.modifiers.new("bev", "BEVEL"); mod.width = bevel; mod.segments = 2
    if material: ob.data.materials.append(material)
    return ob

def box(name, loc, size, material, bevel=0.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name; ob.dimensions = size
    return _finish(ob, material, bevel)

def cyl(name, loc, radius, depth, material, rot=(0, 0, 0), verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name
    return _finish(ob, material, 0.0)

def cone(name, loc, r1, r2, depth, material, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object; ob.name = name
    return _finish(ob, material, 0.0)

D = math.radians

# ================= BODY =================
for s in (-1, 1):
    box(f"thigh{s}", (0.42*s, 0, 0.78), (0.52, 0.56, 0.85), FUR, 0.09)
    box(f"shin{s}",  (0.46*s, 0.01, 0.33), (0.44, 0.48, 0.5), ARMOR2, 0.06)
    box(f"foot{s}",  (0.47*s, -0.14, 0.09), (0.5, 0.78, 0.18), FUR2, 0.05)
    for c in (-1, 0, 1):
        cone(f"fclaw{s}_{c}", (0.47*s + 0.15*c, -0.58, 0.07), 0.055, 0.0, 0.3, BONE, rot=(D(112), 0, 0))
box("pelvis", (0, 0, 1.28), (1.25, 0.72, 0.5), ARMOR2, 0.08)

box("belly", (0, 0, 1.62), (1.12, 0.66, 0.42), FUR, 0.1)
box("chest", (0, -0.02, 2.12), (1.58, 0.82, 0.78), FUR, 0.12)
box("chestplate", (0, -0.42, 2.14), (1.3, 0.14, 0.68), ARMOR, 0.04)
box("core", (0, -0.51, 2.14), (0.22, 0.06, 0.22), GLOW, 0.01)
for i, dx in enumerate((-0.42, 0.42)):
    box(f"vent{i}", (dx, -0.51, 1.98), (0.07, 0.05, 0.26), GLOW, 0.005)
for i in range(3):
    box(f"scar{i}", (0.24 + 0.15*i, -0.5, 2.16), (0.04, 0.03, 0.34), SCAR, 0.005, rot=(0, D(32), 0))
for i, (z, sz) in enumerate(((2.42, 0.34), (2.05, 0.42), (1.68, 0.36))):
    cone(f"spike{i}", (0, 0.36, z), 0.13, 0.0, sz, SPIKE, rot=(D(-32), 0, 0))

for s in (-1, 1):
    box(f"pauldron{s}", (0.97*s, 0, 2.38), (0.8*PS, 0.74*PS, 0.68*PS), ARMOR, 0.14, rot=(0, 0, D(8)*s))
    if THEME_NAME == "titan":
        box(f"pauldron_top{s}", (0.99*s, 0, 2.62), (0.66, 0.6, 0.18), ARMOR2, 0.06, rot=(0, 0, D(8)*s))
    for k, dz in enumerate((0.22, 0.05, -0.12)):
        cone(f"pspike{s}_{k}", (1.04*s, 0.05, 2.56 + dz), 0.11, 0.0, 0.56, SPIKE, rot=(0, D(52)*s, 0))
    cyl(f"uarm{s}", (1.12*s, -0.05, 1.95), 0.21, 0.62, FUR, rot=(D(8), 0, D(10)*s))
    box(f"gauntlet{s}", (1.2*s, -0.14, 1.42), (0.46, 0.5, 0.62), ARMOR, 0.06)
    box(f"fist{s}", (1.22*s, -0.2, 1.02), (0.42, 0.44, 0.3), ARMOR2, 0.05)
    for c in range(4):
        cone(f"kclaw{s}_{c}", (1.22*s + (c-1.5)*0.1, -0.42, 0.94), 0.04, 0.0, 0.3, BONE, rot=(D(105), 0, 0))

# ================= WEAPONS PER THEME =================
W = T["weapon"]
if W == "rifle":
    # chunky assault rifle in the right fist, angled forward
    box("rifle_body", (1.24, -0.52, 1.06), (0.13, 0.78, 0.2), ARMOR2, 0.02, rot=(D(24), 0, 0))
    cyl("rifle_barrel", (1.24, -0.92, 1.24), 0.035, 0.42, STEEL, rot=(D(66), 0, 0))
    box("rifle_mag", (1.24, -0.5, 0.82), (0.09, 0.16, 0.3), ARMOR, 0.015, rot=(D(14), 0, 0))
    box("rifle_sight", (1.24, -0.42, 1.24), (0.05, 0.18, 0.06), ARMOR2, 0.01)
    box("rifle_light", (1.24, -0.78, 1.13), (0.05, 0.05, 0.05), GLOW, 0.005)
    # antenna mast on head + glow tip
    cyl("mast", (0.42, 0.1, 3.32), 0.022, 0.62, STEELD)
    bpy.ops.mesh.primitive_uv_sphere_add(location=(0.42, 0.1, 3.66), radius=0.05)
    tip = bpy.context.active_object; tip.name = "mast_tip"; tip.data.materials.append(GLOW)
elif W == "greatsword":
    # huge ice greatsword, blade down-forward from the right fist
    cyl("sword_grip", (1.23, -0.44, 1.04), 0.05, 0.26, ARMOR2, rot=(D(90), 0, 0))
    box("sword_pommel", (1.23, -0.28, 1.04), (0.11, 0.08, 0.11), STEEL, 0.02)
    box("sword_guard", (1.23, -0.56, 1.04), (0.48, 0.07, 0.09), STEEL, 0.01)
    box("sword_blade", (1.23, -0.56, 0.58), (0.27, 0.05, 0.86), CRYSTAL, 0.01)
    cone("sword_tip", (1.23, -0.56, 0.05), 0.135, 0.0, 0.22, CRYSTAL, rot=(D(180), 0, 0))
elif W == "dualblade":
    # forearm blades both sides + crossed katanas on the back
    EBLADE = mat("eblade", (0.03, 0.01, 0.05), 0.0, 0.35, emission=(0.45, 0.16, 1.0), estr=1.5)
    box("bladeR", (1.36, -0.72, 1.30), (0.06, 1.0, 0.34), EBLADE, 0.01, rot=(D(42), 0, 0))
    box("bladeL", (-1.36, -0.72, 1.30), (0.06, 1.0, 0.34), EBLADE, 0.01, rot=(D(42), 0, 0))
    for s in (-1, 1):
        box(f"katana{s}", (0.17*s, 0.52, 2.14), (0.055, 0.05, 1.55), STEELD, 0.008, rot=(0, 0, D(38)*s))
        box(f"katana_edge{s}", (0.17*s, 0.545, 2.14), (0.02, 0.012, 1.5), GLOW, 0.0, rot=(0, 0, D(38)*s))
        cyl(f"katana_grip{s}", (0.17*s - 0.5*s, 0.52, 1.52), 0.032, 0.3, ARMOR2, rot=(0, 0, D(38)*s + D(90)))
elif W == "hammer":
    # massive war hammer planted beside the right fist
    cyl("hammer_handle", (1.3, -0.3, 0.95), 0.05, 1.9, ARMOR2, rot=(D(6), 0, 0))
    box("hammer_head", (1.36, -0.4, 0.32), (0.66, 0.36, 0.4), ARMOR, 0.04)
    box("hammer_face", (1.36, -0.6, 0.32), (0.5, 0.05, 0.3), STEEL, 0.01)
    box("hammer_core", (1.36, -0.42, 0.32), (0.2, 0.06, 0.2), GLOW, 0.005)
    cone("hammer_spike", (1.36, -0.4, 0.66), 0.09, 0.0, 0.28, STEEL)

# ================= HEAD =================
cyl("neck", (0, -0.05, 2.62), 0.3, 0.34, FUR, rot=(D(14), 0, 0))
box("head", (0, -0.2, 2.92), (0.94, 0.82, 0.7), FUR, 0.13)
box("brow", (0, -0.52, 3.06), (0.8, 0.22, 0.18), ARMOR2, 0.04, rot=(D(-16), 0, 0))
box("eyeL", (-0.2, -0.585, 2.97), (0.24, 0.03, 0.055), GLOWEYE, 0.0, rot=(0, 0, D(-14)))
box("eyeR", (0.2, -0.585, 2.97), (0.24, 0.03, 0.055), GLOWEYE, 0.0, rot=(0, 0, D(14)))
box("muzzle", (0, -0.52, 2.68), (0.56, 0.42, 0.3), MUZZLE, 0.07)
box("nose", (0, -0.72, 2.8), (0.24, 0.1, 0.12), ARMOR2, 0.03)
box("jaw", (0, -0.44, 2.44), (0.5, 0.34, 0.16), MUZZLE, 0.05, rot=(D(10), 0, 0))
for s in (-1, 1):
    cone(f"fangU{s}", (0.18*s, -0.62, 2.54), 0.06, 0.0, 0.36, BONE, rot=(D(180), 0, 0))
    cone(f"fangL{s}", (0.15*s, -0.56, 2.5), 0.04, 0.0, 0.17, BONE, rot=(D(-8), 0, 0))
for i in range(3):
    cone(f"tooth{i}", ((i-1)*0.09, -0.62, 2.58), 0.028, 0.0, 0.12, BONE, rot=(D(180), 0, 0))
for s, h in ((-1, 0.26), (1, 0.46)):
    cone(f"ear{s}", (0.34*s, 0.02, 3.3), 0.15, 0.05, h, FUR, rot=(0, D(10)*s, 0))
    cone(f"eartip{s}", (0.36*s, 0.02, 3.3 + h*0.42), 0.055, 0.0, 0.12, SPIKE, rot=(0, D(10)*s, 0))
cone("tail", (0, 0.48, 1.35), 0.12, 0.02, 0.4, FUR2, rot=(D(58), 0, 0))

# ================= SET =================
cyl("ground", (0, 0, -0.09), 3.7, 0.18, GROUND, verts=48)
bpy.ops.mesh.primitive_torus_add(major_radius=3.5, minor_radius=0.045, location=(0, 0, 0.01))
ring = bpy.context.active_object; ring.name = "ring"; ring.data.materials.append(GLOW)
for i in range(7):
    import random; random.seed(i*7)
    box(f"rock{i}", (random.uniform(-3.4, 3.4), random.uniform(-3.2, 2.6), 0.06),
        (random.uniform(0.14, 0.4),) * 3, ARMOR2, 0.03, rot=(0, 0, D(random.uniform(0, 90))))

# ================= LIGHTS / CAMERA =================
def light(name, typ, loc, energy, color):
    ld = bpy.data.lights.new(name, typ); ld.energy = energy; ld.color = color
    ob = bpy.data.objects.new(name, ld); ob.location = loc
    bpy.context.collection.objects.link(ob); return ob

key = light("key", 'SUN', (-3.4, -4.2, 6.2), 2.5, T["key"])
key.rotation_euler = (D(52), D(-8), D(-48))
light("rim", 'POINT', (3.6, 3.4, 3.4), 700, T["rim"])
light("fill", 'POINT', (0.4, -3.6, 1.6), 150, (1.0, 0.55, 0.3))
key.data.use_shadow = True

cam = bpy.data.cameras.new("cam"); cam.lens = 40
co = bpy.data.objects.new("cam", cam); co.location = (1.05, -6.1, 1.5)
_target = Vector((0, 0, 1.78))
co.rotation_euler = (_target - co.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.collection.objects.link(co); scene.camera = co

world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.005, 0.009, 1)

try:
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception:
    scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1080; scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = OUT
scene.view_settings.look = 'AgX - Medium High Contrast'
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.render.render(write_still=True)
print("RENDERED:", OUT)
