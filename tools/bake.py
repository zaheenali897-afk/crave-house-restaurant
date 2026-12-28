"""Turns the modelled burger and box into what the website draws live: shapes plus texture maps.

The models carry their detail in procedural materials and about two million triangles, too much for a browser.
Here every part is laid out flat and its colour, surface direction, gloss and shading are written into maps.
simplify.mjs then thins the shapes; because the surface direction lives in a map, the fine relief stays.

Needs Blender's Python module (not part of the website):  pip install bpy==5.2.6   (Python 3.13)
Usage: python bake.py OUT_DIR [--only crown,lettuce] [--size 2048] [--ao 64]

Maps per part:  NAME-color.png   NAME-normal.png (object space)   NAME-orm.png (R shade in the closed burger, G gloss, B shade on its own)
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

args = argparse.ArgumentParser()
args.add_argument("out")
args.add_argument("--only", default="")
args.add_argument("--size", type=int, default=2048)
args.add_argument("--ao", type=int, default=64)
args = args.parse_args(sys.argv[1:])
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
from food_model import build  # noqa: E402

scene = bpy.context.scene
TAU = 2 * math.pi
EDGE = 0.012  # empty border inside every rectangle

# --- laying parts flat ------------------------------------------------------------


def corners(me):
    """For every face corner: its point, its face, and the middle of that face."""
    n = len(me.loops)
    points = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", points)
    points = points.reshape(-1, 3)
    vert = np.empty(n, dtype=np.int64)
    me.loops.foreach_get("vertex_index", vert)
    total = np.empty(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get("loop_total", total)
    face = np.repeat(np.arange(len(total)), total)
    p = points[vert]
    middle = np.stack([np.bincount(face, p[:, k]) for k in range(3)], 1) / total[:, None]
    return p, face, middle


def put(ob, uv):
    layer = ob.data.uv_layers.get("flat") or ob.data.uv_layers.new(name="flat")
    layer.data.foreach_set("uv", np.asarray(uv, dtype=np.float32).ravel())
    ob.data.uv_layers.active = layer
    layer.active_render = True


def into(rect, u, v):
    x, y, w, h = rect
    e = EDGE
    return np.stack([x + w * (e + (1 - 2 * e) * np.clip(u, 0, 1)), y + h * (e + (1 - 2 * e) * np.clip(v, 0, 1))], 1)


def disc(p, reach, rect, how=None, centre=(0, 0)):
    """Seen from above, spread out from the middle. how(rho, z) gives the distance walked along the surface."""
    x, y = p[:, 0] - centre[0], p[:, 1] - centre[1]
    rho = np.hypot(x, y)
    s = (how(rho, p[:, 2]) if how else rho) / reach
    t = np.arctan2(y, x)
    return into(rect, 0.5 + 0.5 * s * np.cos(t), 0.5 + 0.5 * s * np.sin(t))


def band(p, face, middle, low, high, rect, centre=(0, 0), rows=2):
    """The side of a disc, unrolled into rows so it gets twice the detail."""
    t = (np.arctan2(p[:, 1] - centre[1], p[:, 0] - centre[0]) / TAU) % 1.0
    m = (np.arctan2(middle[:, 1] - centre[1], middle[:, 0] - centre[0]) / TAU) % 1.0
    m = m[face]
    t = np.where(t - m > 0.5, t - 1, np.where(m - t > 0.5, t + 1, t))
    row = np.minimum(np.floor(m * rows), rows - 1)
    u = 0.02 + 0.96 * (t * rows - row)
    x, y, w, h = rect
    v = np.clip((p[:, 2] - low) / (high - low), 0, 1)
    e = 0.05
    return np.stack([x + w * np.clip(u, 0.002, 0.998), y + h / rows * (row + e + (1 - 2 * e) * v)], 1)


def puck(ob, rects, centre=None, sides=None):
    """A round, flat thing: top, bottom and side each get their own place."""
    p, face, middle = corners(ob.data)
    if centre is None:
        centre = (p[:, 0].min() + p[:, 0].max()) / 2, (p[:, 1].min() + p[:, 1].max()) / 2
    low, high = p[:, 2].min(), p[:, 2].max()
    t = np.arctan2(p[:, 1] - centre[1], p[:, 0] - centre[0])
    rho = np.hypot(p[:, 0] - centre[0], p[:, 1] - centre[1])
    bins = ((t / TAU) % 1 * 72).astype(int) % 72
    rim = np.zeros(72)
    np.maximum.at(rim, bins, rho)
    mt = np.arctan2(middle[:, 1] - centre[1], middle[:, 0] - centre[0])
    inward = rim[((mt / TAU) % 1 * 72).astype(int) % 72] - np.hypot(middle[:, 0] - centre[0], middle[:, 1] - centre[1])
    half, mid = (high - low) / 2, (high + low) / 2
    side = (inward < half - np.abs(middle[:, 2] - mid)) & (np.abs(middle[:, 2] - mid) < half * 0.93)
    up = middle[:, 2] > mid
    if sides is not None:  # a cut surface is always "top"
        side, up = sides(side, up)
    top, bottom, strip = rects
    reach = rim.max() * 1.01
    uv = np.where((side[face])[:, None], band(p, face, middle, low, high, strip, centre), np.where(up[face][:, None], disc(p, reach, top, centre=centre), disc(p, reach, bottom, centre=centre)))
    put(ob, uv)


def apply(ob):
    fresh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = fresh


def shell(ob, flat, front, back):
    """A sheet given thickness: its two sides get separate places. flat(points) lays the sheet out in 0..1."""
    later = [(m.name, m.type) for m in ob.modifiers if m.type != "SOLIDIFY"]
    kept = {}
    for name, kind in later:
        m = ob.modifiers[name]
        kept[name] = (kind, {k: getattr(m, k) for k in ("width", "segments", "limit_method", "factor", "iterations") if hasattr(m, k)})
        ob.modifiers.remove(m)
    before = len(ob.data.polygons)
    laid = flat(ob)  # one place per point of the sheet
    count = len(ob.data.vertices)
    apply(ob)
    me = ob.data
    vert = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get("vertex_index", vert)
    _, face, _ = corners(me)
    uv = laid[vert % count]
    second = (face >= before) & (face < 2 * before)
    put(ob, np.where(second[:, None], into(back, uv[:, 0], uv[:, 1]), into(front, uv[:, 0], uv[:, 1])))
    for name, (kind, values) in kept.items():
        m = ob.modifiers.new(name, kind)
        for k, v in values.items():
            setattr(m, k, v)
    if kept:
        apply(ob)


def points(ob):
    p = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


def by_grid(rows, cols, wrap):
    """The sheet as it was built, row by row; round ones are spread out from the middle."""
    def lay(ob):
        i, j = np.divmod(np.arange(len(ob.data.vertices)), cols)
        if not wrap:
            return np.stack([j / (cols - 1), i / (rows - 1)], 1)
        t, s = TAU * j / cols, i / (rows - 1)
        return np.stack([0.5 + 0.5 * s * np.cos(t), 0.5 + 0.5 * s * np.sin(t)], 1)
    return lay


def square_out(ob):
    """An open tray pressed flat: the walls fold outwards from the floor."""
    p = points(ob)
    ring = len(p) // RINGS
    rows = p.reshape(RINGS, ring, 3)
    walked = np.concatenate([np.zeros((1, ring)), np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=2), axis=0)])
    walked += np.linalg.norm(rows[0, :, :2], axis=1)
    rim = rows[-1, :, :2]
    way = rim / np.abs(rim).max(axis=1, keepdims=True)  # to the edge of a square
    s = walked / walked[-1:]
    flat = way[None] * s[:, :, None]
    return (0.5 + 0.5 * flat).reshape(-1, 2)


RINGS = 14


def join(obs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in obs:
        ob.parent = None
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    return ob


# --- the parts ----------------------------------------------------------------------

ONLY = set(args.only.split(",")) if args.only else None
layers = build(cut=True)
food, extras, box = {}, [], {}



def outward(ob, up=None):
    """Turns the surface to face out (closed shapes) or towards the given side (sheets)."""
    me = ob.data
    n, c, area = (np.empty(len(me.polygons) * k) for k in (3, 3, 1))
    me.polygons.foreach_get("normal", n)
    me.polygons.foreach_get("center", c)
    me.polygons.foreach_get("area", area)
    n, c = n.reshape(-1, 3), c.reshape(-1, 3)
    out = (n[:, 2] * area).sum() * up if up else (((c - c.mean(0)) * n).sum(1) * area).sum()
    if out < 0:
        me.flip_normals()
        print("turned", ob.name)


for ob in (layers["heel"][0], layers["crown"][0], layers["crown"][2], *layers["pickles"], *layers["tomato"], layers["lettuce"][-1]):
    outward(ob)
for ob in (layers["heel"][1], *layers["lettuce"][:-1]):
    outward(ob, 1)
outward(layers["crown"][1], -1)

heel, heel_face = layers["heel"]
puck(heel, ((0.5, 0.75, 0.25, 0.25), (0.75, 0.75, 0.25, 0.25), (0, 0, 1, 0.5)))
p, _, _ = corners(heel_face.data)
put(heel_face, disc(p, 1.05, (0, 0.5, 0.5, 0.5)))
food["heel"] = [heel, heel_face]

for n, ob in enumerate(layers["pickles"]):
    x, y = (n % 3) / 3, (n // 3) / 2
    puck(ob, ((x, y, 1 / 6, 1 / 4), (x + 1 / 6, y, 1 / 6, 1 / 4), (x, y + 1 / 4, 1 / 3, 1 / 4)))
food["pickles"] = layers["pickles"]

HALF = ((0, 0.5, 0.5, 0.5), (0.5, 0.5, 0.5, 0.5), (0, 0, 1, 0.5))
patty_low, cheese_low = layers["patty-lower"]
puck(patty_low, HALF, (0, 0))
food["patty"] = [patty_low]
for name, ob, top in (("half-low", layers["patty"][0], True), ("half-high", layers["patty"][1], False)):
    torn = np.empty(len(ob.data.polygons), dtype=np.int64)
    ob.data.polygons.foreach_get("material_index", torn)
    puck(ob, HALF, (0, 0), lambda side, up, torn=torn, top=top: (side & (torn == 0), np.where(torn == 1, top, np.where(side, up, not top))))
    food[name] = [ob]

SHEET = 190
for ob, x in ((cheese_low, 0), (layers["cheese"][0], 0.5)):
    shell(ob, by_grid(SHEET, SHEET, False), (x, 0.5, 0.5, 0.5), (x, 0, 0.5, 0.5))
food["cheese-low"], food["cheese"] = [cheese_low], [layers["cheese"][0]]

*tomatoes, dew_red = layers["tomato"]
for n, ob in enumerate(tomatoes[:3]):
    puck(ob, ((n / 3, 0.62, 1 / 3, 0.38), (n / 3, 0.36, 0.25, 0.26), (n / 3, 0.24, 1 / 3, 0.12)), (0, 0))
for n, ob in enumerate(tomatoes[3:]):
    rings, section, cols = 3, 22, 200
    i, j = np.divmod(np.arange(len(ob.data.vertices)), cols)
    vert = np.empty(len(ob.data.loops), dtype=np.int64)
    ob.data.loops.foreach_get("vertex_index", vert)
    _, face, _ = corners(ob.data)
    first = np.arange(len(face)) % 4
    u, v = j[vert] / cols, (i[vert] % section) / (section - 1)
    wrapped = np.maximum.reduceat(u, np.arange(0, len(u), 4)) - np.minimum.reduceat(u, np.arange(0, len(u), 4)) > 0.5
    u = np.where(wrapped[face] & (u < 0.5), u + 1, u) / (1 + 1 / cols)
    k = i[vert] // section
    uv = np.empty((len(u), 2))
    for r in range(rings):
        uv = np.where((k == r)[:, None], into((n / 3, 0.08 * r, 1 / 3, 0.08), u, v), uv)
    put(ob, uv)
food["tomato"] = tomatoes

*leaves, dew_green = layers["lettuce"]
for n, ob in enumerate(leaves):
    laid = by_grid(64, 330, False)(ob)
    vert = np.empty(len(ob.data.loops), dtype=np.int64)
    ob.data.loops.foreach_get("vertex_index", vert)
    put(ob, into(((n % 2) / 2, (n // 2) / 4, 0.5, 0.25), laid[vert][:, 0], laid[vert][:, 1]))
food["lettuce"] = leaves

shell(layers["sauce"][0], by_grid(70, 520, True), (0, 0, 0.5, 1), (0.5, 0, 0.5, 1))
food["sauce"] = layers["sauce"]

crown, crown_face, sesame = layers["crown"]
p, _, _ = corners(crown.data)
put(crown, disc(p, math.radians(104), (0, 0.27, 0.73, 0.73), lambda rho, z: np.arctan2(rho, z - 0.2)))
p, _, _ = corners(crown_face.data)
put(crown_face, disc(p, 1.05, (0.73, 0, 0.27, 0.27)))
food["crown"] = [crown, crown_face]
extras = {"sesame": [sesame], "dew-red": [dew_red], "dew-green": [dew_green]}

food = {name: join(obs, name) for name, obs in food.items()}
extras = {name: join(obs, name) for name, obs in extras.items()}

import box_model  # noqa: E402

shell(box_model.base, square_out, (0, 0.5, 0.5, 0.5), (0.5, 0.5, 0.5, 0.5))
shell(box_model.lid, square_out, (0, 0, 0.5, 0.5), (0.5, 0, 0.5, 0.5))
p, _, _ = corners(box_model.paper.data)
put(box_model.paper, into((0, 0, 1, 1), 0.5 + p[:, 0] / 3.4, 0.5 + p[:, 1] / 3.4))
mark = next(ob for ob in scene.objects if ob.name.startswith("mark"))
mark.data.transform(mark.matrix_local)
mark.matrix_local.identity()
mark.parent = None
box = {"tray": join([box_model.base], "tray"), "lid": join([box_model.lid], "lid"), "paper": join([box_model.paper], "paper")}
mark.name = mark.data.name = "mark"

# --- baking ---------------------------------------------------------------------------

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.render.bake.margin = 10
scene.render.bake.use_clear = False
scene.view_settings.view_transform = "Standard"
EVERYTHING = [*food.values(), *extras.values(), *box.values(), mark]


def visible(obs):
    for ob in EVERYTHING:
        ob.hide_render = ob not in obs


def rewire(socket):
    """Shows the value that feeds one input of the material as plain light, so it can be baked as is."""
    done = []
    for mat in bpy.data.materials:
        if not mat.use_nodes or "Principled BSDF" not in mat.node_tree.nodes:
            continue
        t = mat.node_tree
        source, end = t.nodes["Principled BSDF"].inputs[socket], t.nodes["Material Output"].inputs["Surface"]
        lamp = t.nodes.new("ShaderNodeEmission")
        if source.links:
            t.links.new(source.links[0].from_socket, lamp.inputs[0])
        elif socket == "Base Color":
            lamp.inputs[0].default_value = source.default_value
        else:
            lamp.inputs[0].default_value = (*[source.default_value] * 3, 1)
        was = end.links[0].from_socket
        t.links.new(lamp.outputs[0], end)
        done.append((t, lamp, was, end))

    def undo():
        for t, lamp, was, end in done:
            t.links.new(was, end)
            t.nodes.remove(lamp)
    return undo


def bake(obs, image, kind, samples, **more):
    scene.cycles.samples = samples
    for ob in obs:
        for slot in ob.material_slots:
            t = slot.material.node_tree
            node = t.nodes.get("target") or t.nodes.new("ShaderNodeTexImage")
            node.name = "target"
            node.image = image
            t.nodes.active = node
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type=kind, use_clear=False, margin=10, **more)


def canvas(name, size, color=False):
    image = bpy.data.images.new(name, size, size, alpha=False, float_buffer=not color)
    image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    if color:
        image.generated_color = (0, 0, 0, 1)
    return image


def pixels(image):
    a = np.empty(len(image.pixels), dtype=np.float32)
    image.pixels.foreach_get(a)
    return a.reshape(image.size[1], image.size[0], 4)


def save(image, file):
    image.filepath_raw, image.file_format = str(OUT / file), "PNG"
    image.save()
    print("saved", file, flush=True)


BURGER = list(food.values())
SETS = {
    "crown": ["crown"], "heel": ["heel"], "pickles": ["pickles"], "patty": ["patty"], "half-low": ["half-low"], "half-high": ["half-high"],
    "cheese": ["cheese", "cheese-low"], "tomato": ["tomato"], "lettuce": ["lettuce"], "sauce": ["sauce"], "box": ["tray", "lid"], "paper": ["paper"],
}
SMALL = {"pickles", "sauce", "paper"}
parts = {**food, **box}

bpy.ops.object.select_all(action="DESELECT")
if not (OUT / "shapes.glb").exists():
    for ob in EVERYTHING:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / "shapes.glb"), use_selection=True, export_materials="NONE", export_normals=True, export_texcoords=True, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False)

for name, members in SETS.items():
    if (ONLY and name not in ONLY) or (OUT / f"{name}-orm.png").exists():
        continue
    obs = [parts[m] for m in members]
    size = args.size // 2 if name in SMALL else args.size
    visible(obs)
    image = canvas(name + "c", size, True)
    undo = rewire("Base Color")
    bake(obs, image, "EMIT", 4)
    undo()
    save(image, f"{name}-color.png")
    image = canvas(name + "n", size)
    bake(obs, image, "NORMAL", 4, normal_space="OBJECT", normal_r="POS_X", normal_g="POS_Z", normal_b="NEG_Y")  # the browser's axes
    save(image, f"{name}-normal.png")
    small = size // 2
    gloss = canvas(name + "r", small)
    undo = rewire("Roughness")
    bake(obs, gloss, "EMIT", 4)
    undo()
    own, closed = canvas(name + "o", small), canvas(name + "a", small)
    for ob in obs:
        visible([ob] if name != "box" and name != "paper" else [ob, box["tray"]] if ob != box["lid"] else [ob])
        bake([ob], own, "AO", args.ao)
        if name in ("box", "paper"):
            continue
        visible(BURGER)
        bake([ob], closed, "AO", args.ao)
    a, g, o = pixels(closed if name not in ("box", "paper") else own), pixels(gloss), pixels(own)
    both = canvas(name + "orm", small)
    out = np.ones_like(a)
    out[..., 0], out[..., 1], out[..., 2] = a[..., 0], g[..., 0], o[..., 0]
    both.pixels.foreach_set(out.ravel())
    save(both, f"{name}-orm.png")
