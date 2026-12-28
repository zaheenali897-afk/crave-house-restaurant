"""Renders the homepage burger: one whole picture and one transparent picture per layer, same camera.

Needs Blender's Python module (not part of the website):  pip install bpy==5.2.6   (Python 3.13)
Usage: python render_burger.py OUT_DIR [--size 1800] [--samples 200] [--only whole,crown,...]
"""
import argparse
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument("out")
args.add_argument("--size", type=int, default=1800)
args.add_argument("--samples", type=int, default=200)
args.add_argument("--only", default="")
args = args.parse_args(sys.argv[1:])
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)

from burger_model import layers, scene  # noqa: E402  (builds the burger, so only once the arguments are fine)

# --- studio --------------------------------------------------------------------


def light(name, where, target, size, power, color):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.size_y, data.energy, data.color = "RECTANGLE", size[0], size[1], power, color
    ob = bpy.data.objects.new(name, data)
    ob.location = where
    ob.rotation_euler = (Vector(target) - Vector(where)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)


mid = (0, 0, 1.0)
light("key", (-3.6, -3.2, 4.8), mid, (2.2, 2.2), 760, (1, 0.93, 0.84))
light("rim", (3.8, 3.2, 3.4), mid, (1.4, 3.4), 900, (1, 0.80, 0.60))
light("rim-left", (-4.2, 3.0, 2.2), mid, (1.0, 3.0), 170, (1, 0.86, 0.70))
light("fill", (2.8, -5.2, 1.2), mid, (4.0, 3.0), 170, (1, 0.90, 0.80))
light("front-low", (-0.6, -5.4, 0.2), mid, (3.2, 1.0), 60, (1, 0.92, 0.84))

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.95, 0.80, 0.66, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.16

cam = bpy.data.cameras.new("cam")
cam.lens = 105
cam_ob = bpy.data.objects.new("cam", cam)
cam_ob.location = (0, -9.4, 2.75)
cam_ob.rotation_euler = (Vector((0, 0, 0.98)) - cam_ob.location).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(cam_ob)
scene.camera = cam_ob

scene.render.engine = "CYCLES"
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 10
scene.cycles.transparent_max_bounces = 8
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = args.size
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
transforms = bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items.keys()
scene.view_settings.view_transform = "Khronos PBR Neutral" if "Khronos PBR Neutral" in transforms or not transforms else "Standard"
scene.view_settings.exposure = -0.1

wanted = [w for w in args.only.split(",") if w] or ["whole", *layers]
for name in wanted:
    for key, obs in layers.items():
        for ob in obs:
            ob.hide_render = name != "whole" and key != name
    scene.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", name, flush=True)
