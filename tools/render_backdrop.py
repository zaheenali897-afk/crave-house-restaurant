"""Renders the still picture behind the pages: folds of black glass in red light.

Needs Blender's Python module (not part of the website):  pip install bpy==5.2.6   (Python 3.13)
Usage: python render_backdrop.py OUT.png [--scale 100] [--samples 64]
"""
import argparse
import math
import sys

import bpy
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument("out")
args.add_argument("--scale", type=int, default=100)
args.add_argument("--samples", type=int, default=64)
args = args.parse_args(sys.argv[1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# one sheet of glass, folded like cloth
rows, cols = 220, 420
verts, faces = [], []
for i in range(rows):
    for j in range(cols):
        x, y = (j / (cols - 1) - 0.5) * 16, (i / (rows - 1) - 0.5) * 10
        along = 0.82 * x + 0.57 * y + 0.55 * math.sin(0.55 * y - 0.3 * x)
        z = 0.62 * math.sin(1.15 * along) + 0.20 * math.sin(2.7 * along + 1.1 + 0.4 * y) + 0.25 * math.sin(0.5 * y + 0.8)
        verts.append((x, y, z))
for i in range(rows - 1):
    for j in range(cols - 1):
        a = i * cols + j
        faces.append((a, a + 1, a + cols + 1, a + cols))
me = bpy.data.meshes.new("sheet")
me.from_pydata(verts, [], faces)
me.polygons.foreach_set("use_smooth", [True] * len(faces))
ob = bpy.data.objects.new("sheet", me)
scene.collection.objects.link(ob)
mat = bpy.data.materials.new("black glass")
mat.use_nodes = True
node = mat.node_tree.nodes["Principled BSDF"]
for key, value in {"Base Color": (0.006, 0.0015, 0.002, 1), "Roughness": 0.34, "Coat Weight": 1.0, "Coat Roughness": 0.10}.items():
    node.inputs[key].default_value = value
me.materials.append(mat)


def panel(where, target, size, power, color):
    data = bpy.data.lights.new("panel", "AREA")
    data.shape, data.size, data.size_y, data.energy, data.color = "RECTANGLE", size[0], size[1], power, color
    lamp = bpy.data.objects.new("panel", data)
    lamp.location = where
    lamp.rotation_euler = (Vector(target) - Vector(where)).to_track_quat("-Z", "Y").to_euler()
    lamp.visible_camera = False
    scene.collection.objects.link(lamp)


RED = (1, 0.012, 0.018)
panel((9, 6, 6), (2, 0, 0), (6, 12), 1300, RED)
panel((-10, -4, 4), (-2, 0, 0), (3, 9), 420, RED)
panel((5, -8, 7), (3, -1, 0), (7, 0.3), 45, (1, 0.9, 0.88))

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.0015, 0.002, 1)

cam = bpy.data.cameras.new("cam")
cam.lens = 60
eye = bpy.data.objects.new("cam", cam)
eye.location = (0, -5.5, 12)
eye.rotation_euler = (Vector((0, 0, 0)) - eye.location).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(eye)
scene.camera = eye
scene.render.engine = "CYCLES"
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
scene.render.resolution_x, scene.render.resolution_y = 1920, 1200
scene.render.resolution_percentage = args.scale
scene.render.image_settings.file_format = "PNG"
scene.view_settings.view_transform = "Standard"
scene.render.filepath = args.out
bpy.ops.render.render(write_still=True)
