"""Renders the opening film: the burger under a glass dome, on black, in red light.

One continuous shot. The dome lifts, the camera goes round while the nine layers part, and everything closes
again. The website ties it to the scrollbar. The names beside the layers need to know where each layer is, so
the script also writes marks.json: the edge of every layer, in parts of the picture, at the open pose.

Needs Blender's Python module (not part of the website):  pip install bpy==5.2.6   (Python 3.13)
Usage: python render_film.py OUT_DIR --shape wide|tall [--frames 120] [--from 0] [--step 1] [--scale 100] [--samples 64]
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument("out")
args.add_argument("--shape", choices=["wide", "tall"], default="wide")
args.add_argument("--frames", type=int, default=120)
args.add_argument("--from", dest="first", type=int, default=0)
args.add_argument("--step", type=int, default=1)
args.add_argument("--only", default="", help="Frame numbers, separated by commas")
args.add_argument("--scale", type=int, default=100)
args.add_argument("--samples", type=int, default=64)
args.add_argument("--marks", action="store_true", help="Write marks.json and stop")
args = args.parse_args(sys.argv[1:])
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
WIDE = args.shape == "wide"

from burger_model import layers, scene  # noqa: E402

BASE = 0.2  # the burger stands on the plinth
home = {ob: ob.location.copy() for obs in layers.values() for ob in obs}


def shader(name, **inputs):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes["Principled BSDF"]
    for key, value in inputs.items():
        node.inputs[key.replace("_", " ")].default_value = value
    return mat


def turned(name, profile, mat, steps=160):
    """A solid of revolution."""
    verts, faces, n = [], [], len(profile)
    for j in range(steps):
        a = 2 * math.pi * j / steps
        verts += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for j in range(steps):
        for i in range(n - 1):
            a, b = j * n + i, ((j + 1) % steps) * n + i
            faces.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(faces))
    me.validate()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    scene.collection.objects.link(ob)
    return ob


# --- glass, plinth, floor --------------------------------------------------------

glass = bpy.data.materials.new("glass")
glass.use_nodes = True
tree = glass.node_tree
tree.nodes.clear()
out = tree.nodes.new("ShaderNodeOutputMaterial")
clear = tree.nodes.new("ShaderNodeBsdfGlass")
clear.inputs["Color"].default_value = (1, 0.985, 0.98, 1)
clear.inputs["Roughness"].default_value = 0.0
clear.inputs["IOR"].default_value = 1.48
through = tree.nodes.new("ShaderNodeBsdfTransparent")
through.inputs["Color"].default_value = (0.93, 0.90, 0.90, 1)
path = tree.nodes.new("ShaderNodeLightPath")
either = tree.nodes.new("ShaderNodeMixShader")
tree.links.new(path.outputs["Is Shadow Ray"], either.inputs[0])  # light goes through it to the food
tree.links.new(clear.outputs[0], either.inputs[1])
tree.links.new(through.outputs[0], either.inputs[2])
tree.links.new(either.outputs[0], out.inputs[0])

R, WALL, T = 1.72, 1.35, 0.045
outer = [(R + 0.045, 0.0), (R + 0.05, 0.03), (R + 0.02, 0.07), (R, 0.12), (R, WALL)]
outer += [(R * math.cos(a), WALL + 1.62 * math.sin(a)) for a in (math.radians(d) for d in range(4, 89, 4))]
inner = [((R - T) * math.cos(a), WALL + (1.62 - T) * math.sin(a)) for a in (math.radians(d) for d in range(88, 0, -4))]
inner += [(R - T, WALL), (R - T, 0.0), (R + 0.045, 0.0)]
TOP = WALL + 1.62
dome = turned("dome", [*outer, (0.0005, TOP), (0.0005, TOP - T), *inner], glass)
knob = turned("knob", [(0.0005, TOP - 0.01), (0.10, TOP - 0.005), (0.085, TOP + 0.05), (0.07, TOP + 0.09)]
              + [(max(0.0005, 0.19 * math.cos(math.radians(d))), TOP + 0.245 + 0.17 * math.sin(math.radians(d))) for d in range(-66, 91, 6)], glass)
knob.parent = dome

lacquer = shader("lacquer", Base_Color=(0.006, 0.004, 0.005, 1), Roughness=0.10, Coat_Weight=1.0, Coat_Roughness=0.03)
turned("plinth", [(0.0005, 0.2), (1.90, 0.2), (1.935, 0.19), (1.95, 0.165), (1.95, 0.035), (1.935, 0.01), (1.90, 0)], lacquer)
mirror = shader("floor", Base_Color=(0.004, 0.002, 0.003, 1), Roughness=0.34, Specular_IOR_Level=0.55)
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
bpy.context.object.data.materials.append(mirror)

table = bpy.data.collections.new("table")
for ob in list(scene.collection.objects):
    if ob not in home:
        table.objects.link(ob)

ware = bpy.data.collections.new("ware")
for ob in table.objects:
    if ob.name != "Plane":
        ware.objects.link(ob)

# --- light -----------------------------------------------------------------------


def panel(name, where, target, size, power, color, seen=True, only=None):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.size_y, data.energy, data.color = "RECTANGLE", size[0], size[1], power, color
    ob = bpy.data.objects.new(name, data)
    ob.location = where
    ob.rotation_euler = (Vector(target) - Vector(where)).to_track_quat("-Z", "Y").to_euler()
    ob.visible_camera = False
    ob.visible_glossy = ob.visible_transmission = seen
    if only:  # red light turns lettuce grey, so most of it never reaches the food
        ob.light_linking.receiver_collection = only
    scene.collection.objects.link(ob)
    return ob


mid = (0, 0, 1.3)
RED = (1, 0.012, 0.016)
rig = bpy.data.objects.new("rig", None)  # the lights travel with the camera, so the food is always lit from the front
scene.collection.objects.link(rig)
for lamp in (
    panel("key", (-3.4, -4.2, 5.6), mid, (2.4, 2.4), 860, (1, 0.93, 0.85), seen=False),
    panel("fill", (3.4, -5.6, 1.8), mid, (3.6, 3.0), 150, (1, 0.90, 0.82), seen=False),
    panel("strip-left", (-4.6, -1.2, 2.6), mid, (0.22, 4.4), 60, (1, 0.96, 0.94), only=ware),
    panel("strip-right", (4.8, 0.6, 2.4), mid, (0.4, 4.6), 70, RED, only=ware),
    panel("red-back", (1.4, 6.6, 3.0), mid, (7.5, 2.6), 300, RED, seen=False, only=table),
    panel("red-rim", (4.2, 3.6, 2.6), mid, (1.2, 3.0), 170, RED, seen=False),
    panel("red-low", (-4.6, 3.4, 1.0), mid, (1.6, 2.2), 90, RED, seen=False),
    panel("top", (0, 0.8, 9.5), (0, 0, 2), (1.8, 1.8), 260, (1, 0.90, 0.86), seen=False),
):
    lamp.parent = rig


def card(where, target, size, strength):
    """A glowing sheet that fades to nothing at its edges. Only the glass and the lacquer see it."""
    mat = bpy.data.materials.new("card")
    mat.use_nodes = True
    t = mat.node_tree
    t.nodes.clear()
    end, glow = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeEmission")
    spot, ramp, power = t.nodes.new("ShaderNodeTexGradient"), t.nodes.new("ShaderNodeMapping"), t.nodes.new("ShaderNodeMath")
    place, curve = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeMath")
    spot.gradient_type = "SPHERICAL"
    curve.operation, curve.inputs[1].default_value = "POWER", 1.7
    power.operation, power.inputs[1].default_value = "MULTIPLY", strength
    glow.inputs[0].default_value = (*RED, 1)
    t.links.new(place.outputs["Object"], ramp.inputs[0])
    t.links.new(ramp.outputs[0], spot.inputs[0])
    t.links.new(spot.outputs["Fac"], curve.inputs[0])
    t.links.new(curve.outputs[0], power.inputs[0])
    t.links.new(power.outputs[0], glow.inputs[1])
    t.links.new(glow.outputs[0], end.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=2)
    ob = bpy.context.object
    ob.data.materials.append(mat)
    ob.scale = (size[0], size[1], 1)
    ob.location = where
    ob.rotation_euler = (Vector(target) - Vector(where)).to_track_quat("Z", "Y").to_euler()
    ob.visible_camera = ob.visible_shadow = ob.visible_diffuse = False
    ob.parent = rig


card((0.8, 7.0, 2.2), mid, (6.0, 3.4), 0.95)
card((5.6, -1.5, 3.4), mid, (2.2, 3.6), 0.7)

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.0012, 0.0005, 0.0006, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1

# --- the shot ----------------------------------------------------------------------

cam = bpy.data.cameras.new("cam")
cam.lens, cam.sensor_width, cam.sensor_fit = 85, 36, "VERTICAL"
cam.sensor_height = 24
eye = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(eye)
scene.camera = eye


def ease(t, a, b):
    t = max(0.0, min(1.0, (t - a) / (b - a)))
    return t * t * t * (t * (6 * t - 15) + 10)


def between(a, b, t):
    return a + (b - a) * t


STACK = list(layers)  # bottom to top
OPEN = 0.60  # the moment the layers stand furthest apart


def pose(t):
    """Everything in the picture at moment t, from 0 to 1."""
    lift = ease(t, 0.08, 0.40) - ease(t, 0.74, 0.985)
    part = ease(t, 0.26, 0.54) - ease(t, 0.70, 0.90)
    side = 1 - ease(t, 0.04, 0.34)  # the opening frames it to one side, beside the headline
    dome.location = (0, 0, BASE + 0.001 + 7.2 * lift)
    dome.rotation_euler = (0.10 * math.sin(math.pi * lift), 0.05 * math.sin(math.pi * lift), 0)
    for n, name in enumerate(STACK):
        late = part if part in (0, 1) else max(0.0, min(1.0, part * 1.12 - 0.12 * abs(n - 4) / 4))
        for ob in layers[name]:
            ob.location = home[ob] + Vector((0, 0, BASE + late * GAPS[n]))
    turn = math.radians(-20 + 74 * ease(t, 0.0, 1.0) + 10 * t)
    reach = between(between(*REACH_OPENING, ease(t, 0.0, 0.28)), REACH_OPEN, part) + 2.6 * ease(t, 0.84, 1.0)
    height = between(between(2.7, 2.1, ease(t, 0.0, 0.3)), 3.1, part)
    aim = Vector((0, 0, between(AIM, AIM_OPEN, part)))
    eye.location = (reach * math.sin(turn), -reach * math.cos(turn), aim.z + height - 1.0)
    eye.rotation_euler = (aim - eye.location).to_track_quat("-Z", "Y").to_euler()
    rig.rotation_euler = (0, 0, turn)
    cam.shift_x = SHIFT[0] * side + SHIFT_OPEN[0] * part
    cam.shift_y = SHIFT[1] * side + SHIFT_OPEN[1] * part
    bpy.context.view_layer.update()


GAPS = [0.0, 0.42, 0.72, 1.10, 1.42, 1.80, 2.22, 2.62, 3.12]
if WIDE:
    size, REACH_OPENING, REACH_OPEN, AIM, AIM_OPEN = (1600, 900), (16.4, 12.8), 23.5, 1.62, 2.72
    SHIFT, SHIFT_OPEN = (-0.335, 0.0), (0.0, 0)
else:
    size, REACH_OPENING, REACH_OPEN, AIM, AIM_OPEN = (720, 1200), (30.0, 23.0), 36.0, 1.62, 2.72
    SHIFT, SHIFT_OPEN = (0.0, 0.02), (0.09, -0.08)

scene.render.engine = "CYCLES"
scene.cycles.samples = args.samples
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.06
scene.cycles.use_denoising = True
scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
scene.cycles.max_bounces = 8
scene.cycles.glossy_bounces = 4
scene.cycles.transmission_bounces = 8
scene.cycles.transparent_max_bounces = 10
scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
scene.cycles.sample_clamp_indirect = 4
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = size
scene.render.resolution_percentage = args.scale
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "Standard"
scene.view_settings.exposure = -0.35

# where the names point: the right-hand edge of each layer, in parts of the picture
pose(OPEN)
marks = []
for name in reversed(STACK):
    points = [world_to_camera_view(scene, eye, ob.matrix_world @ v.co) for ob in layers[name] for v in list(ob.data.vertices)[::23]]
    ys = [p.y for p in points]
    marks.append([round(max(p.x for p in points), 4), round(1 - (min(ys) + max(ys)) / 2, 4)])
(OUT / "marks.json").write_text(json.dumps({"open": OPEN, "layers": marks}))
if args.marks:
    sys.exit()

wanted = [int(n) for n in args.only.split(",")] if args.only else range(args.first, args.frames, args.step)
for n in wanted:
    file = OUT / f"{n:03d}.png"
    if file.exists():
        continue
    pose(n / (args.frames - 1))
    scene.render.filepath = str(file)
    bpy.ops.render.render(write_still=True)
    print("frame", n, flush=True)
