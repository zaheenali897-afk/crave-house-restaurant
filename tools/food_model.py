"""The House Stack as food: nine layers built from code, for bake.py.

Units: the burger is about 2.1 across, so 1 unit is roughly 5 cm. Shapes carry the big irregularities, materials
the small ones. Call build() after the scene exists; it returns {layer name: [objects]} from bottom to top.
"""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

random.seed(11)
rng = np.random.default_rng(11)

TAU = 2 * math.pi
COL = "col"


def fbm(p, octaves=4, scale=1.0, seed=0.0):
    v, a, f = 0.0, 0.5, scale
    for _ in range(octaves):
        v += a * noise.noise(Vector((p[0] * f + seed, p[1] * f - seed, p[2] * f + 2 * seed)))
        a, f = a * 0.5, f * 2.05
    return v


def step(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def add_mesh(name, verts, faces, colors, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    flat = np.ones((len(verts), 4), dtype=np.float32)
    flat[:, :3] = np.asarray(colors, dtype=np.float32)
    me.color_attributes.new(COL, "FLOAT_COLOR", "POINT").data.foreach_set("color", flat.ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def grid(rows, cols, wrap=True):
    span = cols if wrap else cols - 1
    return [(i * cols + j, i * cols + (j + 1) % cols, (i + 1) * cols + (j + 1) % cols, (i + 1) * cols + j) for i in range(rows - 1) for j in range(span)]


def profile(points, n):
    """A hand-drawn outline, rounded and evenly spaced."""
    p = np.array(points, float)
    for _ in range(3):
        q = [p[0]]
        for a, b in zip(p[:-1], p[1:]):
            q += [a * 0.75 + b * 0.25, a * 0.25 + b * 0.75]
        p = np.array([*q, p[-1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])], axis=1)


def subdivided(ob, levels):
    m = ob.modifiers.new("fine", "SUBSURF")
    m.levels = m.render_levels = levels
    return ob


# --- materials -------------------------------------------------------------------


class Look:
    """A Principled material with small node helpers. Everything is mapped in object space."""

    def __init__(self, name, **inputs):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.b = self.t.nodes["Principled BSDF"]
        self.where = self.t.nodes.new("ShaderNodeTexCoord").outputs["Object"]
        self.bumped = None
        for key, value in inputs.items():
            self.b.inputs[key.replace("_", " ")].default_value = value

    def link(self, a, b):
        self.t.links.new(a, b)

    def color(self):
        n = self.t.nodes.new("ShaderNodeVertexColor")
        n.layer_name = COL
        return n.outputs[0]

    def noise(self, scale, detail=6, rough=0.55, warp=0.0):
        n = self.t.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
        n.inputs["Roughness"].default_value, n.inputs["Distortion"].default_value = rough, warp
        self.link(self.where, n.inputs["Vector"])
        return n.outputs[0]

    def cells(self, scale, feature="F1", jitter=1.0):
        n = self.t.nodes.new("ShaderNodeTexVoronoi")
        n.feature = feature
        n.inputs["Scale"].default_value, n.inputs["Randomness"].default_value = scale, jitter
        self.link(self.where, n.inputs["Vector"])
        return n.outputs["Distance"]

    def crevice(self):
        return self.t.nodes.new("ShaderNodeNewGeometry").outputs["Pointiness"]

    def span(self, value, a, b, c=0.0, d=1.0):
        n = self.t.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        for i, v in zip((1, 2, 3, 4), (a, b, c, d)):
            n.inputs[i].default_value = v
        self.link(value, n.inputs[0])
        return n.outputs[0]

    def blend(self, a, b, amount, how="MIX"):
        n = self.t.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", how
        for socket, value in ((n.inputs[0], amount), (n.inputs[6], a), (n.inputs[7], b)):
            if hasattr(value, "links"):
                self.link(value, socket)
            else:
                socket.default_value = value if isinstance(value, (int, float)) else (*value, 1)
        return n.outputs[2]

    def bump(self, height, strength, distance=0.01):
        n = self.t.nodes.new("ShaderNodeBump")
        n.inputs["Strength"].default_value, n.inputs["Distance"].default_value = strength, distance
        self.link(height, n.inputs["Height"])
        if self.bumped:
            self.link(self.bumped, n.inputs["Normal"])
        self.bumped = n.outputs[0]

    def done(self, color, rough=None, through=0.0, through_color=None):
        self.link(color, self.b.inputs["Base Color"])
        if rough is not None:
            self.link(rough, self.b.inputs["Roughness"])
        if self.bumped:
            self.link(self.bumped, self.b.inputs["Normal"])
        if through:
            leaf = self.t.nodes.new("ShaderNodeBsdfTranslucent")
            self.link(through_color or color, leaf.inputs["Color"])
            if self.bumped:
                self.link(self.bumped, leaf.inputs["Normal"])
            both = self.t.nodes.new("ShaderNodeMixShader")
            both.inputs[0].default_value = through
            self.link(self.b.outputs[0], both.inputs[1])
            self.link(leaf.outputs[0], both.inputs[2])
            self.link(both.outputs[0], self.t.nodes["Material Output"].inputs["Surface"])
        return self.mat


def crust():
    k = Look("crust", Subsurface_Weight=0.12, Subsurface_Radius=(1, 0.42, 0.18), Subsurface_Scale=0.05, Specular_IOR_Level=0.42)
    c = k.blend(k.color(), (0.30, 0.088, 0.015), k.span(k.noise(4.2, 7, 0.58, 0.3), 0.46, 0.74, 0, 0.50))  # uneven browning
    c = k.blend(c, (0.60, 0.29, 0.085), k.span(k.noise(23, 6, 0.6), 0.56, 0.78, 0, 0.30))
    c = k.blend(c, (0.10, 0.024, 0.006), k.span(k.cells(30), 0.0, 0.13, 0.55, 0))  # tiny blisters
    k.bump(k.noise(3.2, 3), 0.25, 0.05)
    k.bump(k.noise(26, 8, 0.65), 0.34, 0.012)
    k.bump(k.noise(120, 4, 0.7), 0.30, 0.004)
    return k.done(c, k.span(k.noise(12, 7, 0.65), 0.35, 0.68, 0.30, 0.62))


def crumb():
    k = Look("crumb", Subsurface_Weight=0.2, Subsurface_Radius=(1, 0.5, 0.25), Subsurface_Scale=0.05, Specular_IOR_Level=0.2)
    pores = k.cells(20, "SMOOTH_F1")
    c = k.blend(k.color(), (0.20, 0.070, 0.018), k.span(k.noise(8, 9, 0.68, 0.6), 0.50, 0.72, 0, 0.75))
    c = k.blend(c, (0.33, 0.15, 0.05), k.span(pores, 0.0, 0.22, 0.6, 0))
    k.bump(pores, 0.55, 0.03)
    k.bump(k.noise(42, 9, 0.7), 0.7, 0.018)
    return k.done(c, k.span(k.noise(20), 0.3, 0.7, 0.62, 0.92))


def seed_look():
    k = Look("sesame", Subsurface_Weight=0.3, Subsurface_Radius=(1, 0.7, 0.4), Subsurface_Scale=0.02, Specular_IOR_Level=0.4)
    k.bump(k.noise(60, 5), 0.25, 0.004)
    return k.done(k.color(), k.span(k.noise(30), 0.3, 0.7, 0.35, 0.6))


def beef(inside=False):
    k = Look("beef inside" if inside else "beef", Subsurface_Weight=0.10, Subsurface_Radius=(1, 0.3, 0.15), Subsurface_Scale=0.03, Specular_IOR_Level=0.55)
    bits = k.noise(9, 8, 0.6, 0.3)
    if inside:  # cooked through, juicy in the middle
        c = k.blend((0.095, 0.034, 0.015), (0.215, 0.086, 0.040), k.span(k.noise(16, 7, 0.65, 0.8), 0.38, 0.66))
        c = k.blend(c, (0.36, 0.19, 0.10), k.span(k.noise(31, 6, 0.6, 1.2), 0.62, 0.76, 0, 0.45))
        c = k.blend(c, (0.26, 0.070, 0.045), k.span(k.noise(2.4, 4), 0.48, 0.68, 0, 0.45))  # a little pink left
        c = k.blend(c, (0.055, 0.018, 0.009), k.span(k.crevice(), 0.40, 0.50, 0.9, 0))
    else:
        c = k.blend((0.105, 0.040, 0.015), (0.285, 0.122, 0.048), k.span(bits, 0.36, 0.66))
        c = k.blend(c, (0.012, 0.006, 0.004), k.span(k.noise(3.1, 7, 0.65, 0.5), 0.52, 0.74, 0, 0.72))  # char
        c = k.blend(c, (0.42, 0.225, 0.105), k.span(k.crevice(), 0.51, 0.60, 0, 0.55))
        c = k.blend(c, (0.030, 0.011, 0.005), k.span(k.crevice(), 0.36, 0.48, 0.85, 0))
    k.bump(k.noise(30, 9, 0.68, 0.4), 0.75, 0.02)
    k.bump(k.noise(95, 5, 0.7), 0.5, 0.006)
    return k.done(c, k.span(k.noise(7, 8, 0.7), 0.38, 0.62, 0.20, 0.66))  # juice in some places, dry in others


def cheddar():
    k = Look("cheddar", Subsurface_Weight=0.55, Subsurface_Radius=(1, 0.42, 0.07), Subsurface_Scale=0.075, Specular_IOR_Level=0.42)
    c = k.blend(k.color(), (0.93, 0.44, 0.045), k.span(k.noise(4, 6), 0.4, 0.7, 0, 0.6))
    k.bump(k.noise(6, 4, 0.5), 0.28, 0.04)
    k.bump(k.cells(17, "SMOOTH_F1"), 0.10, 0.02)
    k.bump(k.noise(70, 6, 0.65), 0.16, 0.005)
    return k.done(c, k.span(k.noise(9, 7, 0.6), 0.34, 0.68, 0.24, 0.52))


def leaf():
    k = Look("lettuce", Specular_IOR_Level=0.42)
    c = k.blend(k.color(), (0.085, 0.215, 0.018), k.span(k.noise(7, 7, 0.6), 0.48, 0.74, 0, 0.55))
    c = k.blend(c, (0.34, 0.50, 0.10), k.span(k.noise(3.3, 6, 0.6, 1.0), 0.50, 0.72, 0, 0.5))
    k.bump(k.noise(8.5, 3, 0.45, 0.7), 0.75, 0.05)  # blistered between the veins
    k.bump(k.noise(34, 7, 0.62), 0.45, 0.010)
    glow = k.blend(c, (1.7, 1.75, 0.8), 1.0, "MULTIPLY")
    return k.done(c, k.span(k.noise(15, 6), 0.35, 0.68, 0.28, 0.58), 0.38, glow)


def tomato_look():
    k = Look("tomato", Subsurface_Weight=0.45, Subsurface_Radius=(1, 0.18, 0.07), Subsurface_Scale=0.07, Specular_IOR_Level=0.5)
    c = k.blend(k.color(), (0.80, 0.25, 0.12), k.span(k.noise(24, 7, 0.65, 0.5), 0.52, 0.78, 0, 0.38))
    k.bump(k.noise(19, 7, 0.6), 0.32, 0.018)
    k.bump(k.noise(75, 5, 0.65), 0.22, 0.005)
    return k.done(c, k.span(k.noise(11, 6), 0.36, 0.64, 0.12, 0.42))


def onion_look():
    k = Look("onion", Subsurface_Weight=0.5, Subsurface_Radius=(1, 0.75, 0.8), Subsurface_Scale=0.05, Specular_IOR_Level=0.5)
    k.bump(k.noise(28, 6, 0.6), 0.25, 0.008)
    return k.done(k.color(), k.span(k.noise(12), 0.35, 0.65, 0.18, 0.44), 0.15)


def pickle_look():
    k = Look("pickle", Subsurface_Weight=0.45, Subsurface_Radius=(0.6, 0.8, 0.15), Subsurface_Scale=0.05, Specular_IOR_Level=0.5)
    c = k.blend(k.color(), (0.13, 0.17, 0.015), k.span(k.noise(14, 7), 0.5, 0.75, 0, 0.5))
    k.bump(k.noise(26, 7, 0.65), 0.4, 0.015)
    return k.done(c, k.span(k.noise(10), 0.35, 0.65, 0.14, 0.42))


def sauce_look():
    k = Look("sauce", Subsurface_Weight=0.4, Subsurface_Radius=(1, 0.5, 0.25), Subsurface_Scale=0.05, Specular_IOR_Level=0.5)
    c = k.blend((0.70, 0.25, 0.085), (0.80, 0.37, 0.15), k.span(k.noise(8), 0.35, 0.7))
    c = k.blend(c, (0.30, 0.050, 0.012), k.span(k.cells(16), 0.0, 0.11, 0.85, 0))  # paprika
    c = k.blend(c, (0.10, 0.13, 0.02), k.span(k.cells(9.3), 0.0, 0.055, 0.8, 0))  # chopped pickle
    k.bump(k.noise(16, 6), 0.35, 0.02)
    return k.done(c, k.span(k.noise(9), 0.3, 0.7, 0.16, 0.36))


# --- bread -----------------------------------------------------------------------

BASE, GOLD, DEEP = (0.58, 0.275, 0.078), (0.43, 0.135, 0.021), (0.225, 0.054, 0.008)
FACE, TOAST = (0.74, 0.50, 0.23), (0.40, 0.17, 0.045)


def lathe(outline, cols, wobble):
    rows = []
    for r, z in outline:
        for j in range(cols):
            t = TAU * j / cols
            dr, dz = wobble(t, r, z)
            rows.append(((r + dr) * math.cos(t), (r + dr) * math.sin(t), z + dz))
    return np.array(rows), grid(len(outline), cols)


def bun_top(mat, face, sesame):
    outline = profile([(0, 0.71), (0.32, 0.70), (0.66, 0.61), (0.92, 0.44), (1.05, 0.25), (1.065, 0.11), (1.0, 0.03), (0.95, 0.0)], 150)
    cols = 320

    def wob(t, r, z):
        x, y = r * math.cos(t), r * math.sin(t)
        big, dent = fbm((x, y, z), 2, 0.95, 3.1), fbm((x, y, z), 3, 3.1, 9.0)
        inward = min(1, r * 2)
        return (0.075 * big + 0.026 * dent) * inward, 0.055 * big + 0.026 * dent

    v, f = lathe(outline, cols, wob)
    colors = []
    for x, y, z in v:
        n = fbm((x, y, z), 5, 1.9, 1.7)
        c = mix(BASE, GOLD, step(0.02, 0.20, z + 0.16 * n))
        colors.append(mix(c, DEEP, 0.9 * step(0.22, 0.66, z + 0.42 * n)))
    top = add_mesh("crown", v, f, colors, mat)
    return [top, cut_face("crown face", v[-cols:], face, -0.006), scatter(v, outline, cols, sesame)]


def cut_face(name, rim, mat, sink):
    """The toasted side of a bun, closing the ring of points around it."""
    rows, cols, verts, colors = 46, len(rim), [], []
    for i in range(rows):
        u = i / (rows - 1)
        for x, y, z in rim:
            px, py = x * u, y * u
            n = fbm((px, py, 0.3), 5, 2.4, 5.5)
            verts.append((px, py, z + (sink + 0.020 * n) * (1 - u ** 6)))
            colors.append(mix(FACE, TOAST, min(1, max(0, 0.30 + 1.5 * n + 0.55 * step(0.72, 0.98, u)))))
    return add_mesh(name, verts, grid(rows, cols), colors, mat)


def scatter(v, outline, cols, mat):
    """Sesame, pressed a little into the crust, denser on top, never overlapping."""
    picked, tries = [], 0
    while len(picked) < 190 and tries < 12000:
        tries += 1
        rho, t = math.sqrt(rng.random()) * 1.02, rng.random() * TAU
        row = int(np.argmin(np.abs(outline[:, 0] - rho)))
        height = outline[row, 1]
        if height < 0.2 or rng.random() > step(0.16, 0.5, height) * (0.45 + 1.4 * max(0, 0.35 + fbm((rho * math.cos(t), rho * math.sin(t), 4), 2, 1.8, 2))):
            continue
        j = int(t / TAU * cols) % cols
        p = v[row * cols + j]
        if any(np.linalg.norm(p - q[0]) < 0.062 for q in picked):
            continue
        a = v[min(row + 1, len(outline) - 1) * cols + j] - v[max(row - 1, 0) * cols + j]
        n = np.cross(a, v[row * cols + (j + 1) % cols] - p)
        n = n / (np.linalg.norm(n) + 1e-9)
        picked.append((p, n if n[2] > 0 else -n))
    verts, faces, colors, rows, segs = [], [], [], 9, 12
    for p, n in picked:
        base = len(verts)
        turn = Vector(n).to_track_quat("Z", "Y").to_matrix() @ Matrix.Rotation(rng.random() * TAU, 3, "Z") @ Matrix.Rotation(rng.normal(0, 0.22), 3, "Y")
        size, tone = rng.uniform(0.8, 1.15), mix((0.80, 0.62, 0.36), (0.55, 0.28, 0.09), rng.random() ** 1.8)
        for i in range(rows):
            u = math.pi * i / (rows - 1)
            for k in range(segs):
                w, x = TAU * k / segs, math.cos(u)
                fat = math.sin(u) ** 0.85 * (1 - 0.36 * x)
                verts.append(np.array(turn @ (Vector((0.037 * x, 0.0195 * fat * math.cos(w), 0.0105 * fat * math.sin(w))) * size)) + p + n * 0.003)
                colors.append(mix(tone, (0.34, 0.15, 0.05), 0.6 * step(0.75, 1.0, x)))
        faces += [tuple(base + q for q in fc) for fc in grid(rows, segs)]
    return add_mesh("sesame", verts, faces, colors, mat)


def bun_bottom(mat, face):
    outline = profile([(0.95, 0.275), (1.02, 0.262), (1.06, 0.20), (1.065, 0.11), (1.0, 0.02), (0.88, 0.0), (0, 0.0)], 90)

    def wob(t, r, z):
        big = fbm((r * math.cos(t), r * math.sin(t), z), 3, 1.2, 21)
        return 0.09 * big * min(1, r * 2), 0.018 * big

    v, f = lathe(outline, 320, wob)
    colors = [mix(BASE, GOLD, step(-0.12, 0.10, 0.16 - z + 0.22 * fbm((x, y, z), 5, 2.4, 1.1))) for x, y, z in v]
    return [add_mesh("heel", v, f, colors, mat), cut_face("heel face", v[:320], face, 0.012)]


# --- beef ------------------------------------------------------------------------


def patty(seed, mat, inside, height=0.25, radius=1.04, cut=False):
    """Ground meat: a couple of thousand crumbs pressed into a disc and fused. With cut, two halves with a torn middle."""
    crumbs = bmesh.new()
    pick = np.random.default_rng(int(seed * 100))
    for _ in range(4200):
        t, rho = pick.random() * TAU, math.sqrt(pick.random())
        edge = radius * (0.95 + 0.085 * fbm((math.cos(t), math.sin(t), 0), 3, 1.7, seed))
        r = rho * edge
        belly = height * (0.47 - 0.15 * step(0.82, 1.0, rho))
        z = height / 2 + (pick.random() * 2 - 1) * belly
        s = pick.uniform(0.020, 0.050)
        turn = Matrix.Rotation(pick.random() * TAU, 4, "Z") @ Matrix.Rotation(pick.random() * 3, 4, "X")
        shape = Matrix.Diagonal((s * pick.uniform(1.0, 1.9), s, s * pick.uniform(0.75, 1.1), 1))
        bmesh.ops.create_icosphere(crumbs, subdivisions=1, radius=1.0, matrix=Matrix.Translation((r * math.cos(t), r * math.sin(t), z)) @ turn @ shape)
    core = Matrix.Translation((0, 0, height / 2)) @ Matrix.Diagonal((radius * 0.93, radius * 0.93, height * 0.80, 1))
    bmesh.ops.create_cone(crumbs, cap_ends=True, segments=64, radius1=1, radius2=1, depth=1, matrix=core)
    me = bpy.data.meshes.new("patty")
    crumbs.to_mesh(me)
    crumbs.free()
    ob = bpy.data.objects.new("patty", me)
    bpy.context.scene.collection.objects.link(ob)
    fuse = ob.modifiers.new("fuse", "REMESH")
    fuse.mode, fuse.voxel_size = "VOXEL", 0.0105
    calm = ob.modifiers.new("press", "SMOOTH")
    calm.factor, calm.iterations = 0.5, 2
    bake(ob)
    ob.data.materials.append(mat)
    ob.data.materials.append(inside)
    if not cut:
        smooth(ob)
        return [ob]
    halves = []
    for side in (-1, 1):
        half = ob.copy()
        half.data = ob.data.copy()
        bpy.context.scene.collection.objects.link(half)
        tear(half, side, height, seed)
        halves.append(half)
    bpy.data.objects.remove(ob)
    return halves


def bake(ob):
    fresh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.clear()
    ob.data = fresh


def smooth(ob):
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))


def tear(ob, side, height, seed):
    """Keeps the part below (-1) or above (1) an uneven, crumbly surface through the middle."""
    n, w, verts = 260, 1.35, []
    for i in range(n):
        for j in range(n):
            x, y = (i / (n - 1) * 2 - 1) * w, (j / (n - 1) * 2 - 1) * w
            cell = noise.voronoi(Vector((x * 8.5, y * 8.5, seed)))[0]
            verts.append((x, y, height / 2 + 0.040 * (0.45 - min(1, cell[0])) + 0.045 * fbm((x, y, 1), 5, 3.6, seed)))
    far = side * -1.0
    faces = grid(n, n, False)
    ring = [j for j in range(n)] + [i * n + n - 1 for i in range(1, n)] + [(n - 1) * n + j for j in range(n - 2, -1, -1)] + [i * n for i in range(n - 2, 0, -1)]
    base = len(verts)
    verts += [(verts[k][0], verts[k][1], far) for k in ring]
    faces += [(ring[k], ring[(k + 1) % len(ring)], base + (k + 1) % len(ring), base + k) for k in range(len(ring))]
    faces.append(tuple(range(base, base + len(ring))))
    me = bpy.data.meshes.new("tear")
    me.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    knife = bpy.data.objects.new("tear", me)
    me.materials.append(ob.data.materials[1])
    bpy.context.scene.collection.objects.link(knife)
    m = ob.modifiers.new("cut", "BOOLEAN")
    m.operation, m.object, m.solver, m.material_mode = "DIFFERENCE", knife, "EXACT", "TRANSFER"
    bake(ob)
    smooth(ob)
    bpy.data.objects.remove(knife)


# --- cheese and sauce --------------------------------------------------------------


def cheese(turn, mat, seed, half=1.0, rim=1.03, lift=0.0):
    """A square slice, molten: it lies on the meat, bends over the edge and hangs, heaviest at the corners."""
    n, bend = 190, 0.085
    line, verts, colors = np.linspace(-half, half, n), [], []
    for a in line:
        for b in line:
            p, m = 7.0, max(abs(a), abs(b), 1e-6) / half
            k = max((abs(a / half) ** p + abs(b / half) ** p) ** (1 / p), 1e-6)
            x, y = a * m / k, b * m / k
            r, t = math.hypot(x, y), math.atan2(y, x) + turn
            ct, st = math.cos(t), math.sin(t)
            edge = rim + 0.060 * fbm((ct, st, 0), 3, 1.7, seed)
            over = (r - edge) * (1.05 + 0.95 * fbm((ct, st, 0), 3, 2.6, seed + 6))
            sag = 0.030 * fbm((x, y, 0), 3, 2.8, seed)
            if over <= 0:
                rr, z = r, sag + lift
            else:
                angle = min(over / bend, 1.5)
                rest = max(0.0, over - bend * 1.5)
                hug = 0.035 * fbm((ct * 2, st * 2, rest * 2), 3, 3.2, seed + 2)
                rr = edge + bend * math.sin(angle) + rest * 0.05 + hug * min(1, over * 6)
                z = sag + lift - bend * (1 - math.cos(angle)) - rest * (1.06 + 0.5 * step(0.10, 0.34, rest))
            verts.append((rr * ct, rr * st, z))
            colors.append(mix((0.90, 0.345, 0.018), (0.80, 0.245, 0.008), min(1, max(0, 0.5 + 1.2 * fbm((x, y, 0), 4, 2.4, seed)))))
    ob = add_mesh("cheese", verts, grid(n, n, False), colors, mat)
    thick = ob.modifiers.new("thick", "SOLIDIFY")
    thick.thickness, thick.offset = 0.030, 1
    soft = ob.modifiers.new("soft", "BEVEL")
    soft.width, soft.segments, soft.limit_method = 0.013, 3, "ANGLE"
    return ob


def sauce(mat):
    """Burger sauce under the crown. It reaches the edge in places and runs a little there."""
    rows, cols, verts = 70, 520, []
    for i in range(rows):
        u = i / (rows - 1)
        for j in range(cols):
            t = TAU * j / cols
            ct, st = math.cos(t), math.sin(t)
            reach = 0.93 + 0.34 * fbm((ct, st, 0), 4, 2.6, 3) + 0.9 * max(0, fbm((ct * 2, st * 2, 4), 2, 1.6, 8.2) - 0.05)
            r = u * reach
            over, bend = max(0.0, r - 0.99), 0.06
            z = 0.09 * fbm((r * ct, r * st, 1), 4, 3.4, 6)
            if over > 0:
                angle = min(over / bend, 1.45)
                rest = max(0, over - bend * 1.45)
                r, z = 0.99 + bend * math.sin(angle) + 0.04 * rest, z - bend * (1 - math.cos(angle)) - rest
            verts.append((r * ct, r * st, z))
    ob = add_mesh("sauce", verts, grid(rows, cols), [(0.75, 0.3, 0.1)] * len(verts), mat)
    thick = ob.modifiers.new("thick", "SOLIDIFY")
    thick.thickness, thick.offset = 0.05, 1
    round_ = ob.modifiers.new("round", "SMOOTH")
    round_.factor, round_.iterations = 0.6, 9
    return ob


# --- garden ------------------------------------------------------------------------


def lettuce_leaf(n, turn, mat, reach, spread, droop):
    """One leaf from the middle outwards. The outer edge is longer than the space it has, so it ruffles."""
    rows, cols, seed, verts, colors = 64, 330, n * 7.7, [], []
    for i in range(rows):
        u = i / (rows - 1)
        for j in range(cols):
            w = j / (cols - 1) * 2 - 1
            rag = 1 + 0.16 * fbm((w * 2.2, n, 0), 3, 1.6, seed) - 0.17 * w ** 4 + 0.028 * fbm((w * 9, n, 2), 3, 3.0, seed)
            r, side = 0.10 + u * reach * rag, w * spread * (0.42 + 0.58 * u ** 0.7)
            curl = step(0.42, 1.0, u)
            warp = fbm((w * 1.7, u, seed), 3, 1.6, seed)
            slow, fast = 15 * w + 9 * warp + n, 37 * w + 15 * warp + 2 * n
            size = 0.62 + 1.1 * abs(fbm((w * 2.5, 0, seed), 2, 1.4, seed + 3))
            z = curl * size * (0.095 * math.sin(slow) + 0.036 * curl * math.sin(fast))
            z += 0.035 * fbm((r * 2, side * 3, seed), 4, 2.6, seed) * (0.4 + u) - droop * curl ** 2
            r += curl * size * (0.060 * math.cos(slow * 1.0 + 0.7) + 0.028 * math.cos(fast))
            side += curl * 0.035 * math.cos(slow + 2.0) / max(r, 0.4)
            verts.append((r * math.cos(turn + side), r * math.sin(turn + side), z))
            stem = math.exp(-((w / (0.17 * (1.12 - u) + 0.012)) ** 2)) * (1 - 0.75 * u)
            c = mix((0.40, 0.50, 0.12), (0.125, 0.300, 0.020), step(0.30, 0.90, u + 0.5 * warp))
            c = mix(c, (0.060, 0.165, 0.012), 0.55 * step(0.86, 1.0, u + 0.2 * warp))
            rib = 0.0  # side veins leave the stem at a slant and thin out
            for sign in (-1, 1):
                if w * sign > 0:
                    phase = (u - 0.62 * abs(w) + 0.05 * warp) * 8.5
                    rib = max(0.0, 1 - 7.0 * abs(phase - round(phase))) * (1 - 0.8 * abs(w)) * (1 - 0.6 * u)
            verts[-1] = (verts[-1][0], verts[-1][1], verts[-1][2] + 0.016 * rib + 0.03 * stem)
            colors.append(mix(mix(c, (0.42, 0.55, 0.18), 0.55 * rib), (0.62, 0.68, 0.36), 0.85 * stem))
    return add_mesh("lettuce", verts, grid(rows, cols, False), colors, mat)


def lettuce(mat):
    return [
        lettuce_leaf(n, TAU * n / 7 + 0.25 * math.sin(n * 2.3), mat, 1.12 + 0.07 * math.sin(n * 1.9), 0.62, 0.10 + 0.045 * (n % 3))
        for n in range(7)
    ]


def raised(ob, z):
    ob.location.z += z
    return ob


def tomato_slice(x0, y0, z, radius, spin, seed, tilt, mat):
    rows, cols, h = 130, 300, 0.115
    outline = profile([(0, h), (0.93, h), (0.99, h * 0.86), (1.0, h * 0.5), (0.99, h * 0.14), (0.93, 0), (0, 0)], rows)
    verts, colors = [], []
    for r, z0 in outline:
        for j in range(cols):
            t = TAU * j / cols
            x, y = r * math.cos(t), r * math.sin(t)
            wob = 1 + 0.045 * math.sin(3 * t + seed) + 0.03 * math.sin(5 * t + 2 * seed) + 0.02 * fbm((x, y, 0), 3, 4, seed)
            wall = abs(math.sin(2.5 * (t + spin) + 0.45 * math.sin(2 * t + seed) + 0.6 * fbm((x, y, 1), 2, 2.0, seed)))
            pocket = step(0.26, 0.50, wall) * step(0.24, 0.38, r + 0.12 * fbm((x, y, 3), 2, 3, seed)) * (1 - step(0.72, 0.82, r))
            cell = noise.voronoi(Vector((x * 9.5, y * 9.5, seed)))[0][0]
            pip = pocket * (1 - step(0.14, 0.27, cell))
            c = mix((0.60, 0.055, 0.020), (0.74, 0.16, 0.070), min(1, max(0, 0.42 + 1.2 * fbm((x, y, seed), 4, 6, seed))))
            c = mix(c, (0.42, 0.050, 0.010), 0.85 * pocket)
            c = mix(c, (0.70, 0.47, 0.17), 0.85 * pip)
            c = mix(c, (0.80, 0.42, 0.25), 0.6 * (1 - step(0.03, 0.22, r)))
            c = mix(c, (0.40, 0.012, 0.006), step(0.93, 0.985, r))
            dip = (-0.030 * pocket + 0.026 * pip) if z0 > h * 0.6 else (0.030 * pocket - 0.026 * pip) if z0 < h * 0.3 else 0
            verts.append((x * radius * wob, y * radius * wob, z0 + dip))
            colors.append(c)
    ob = add_mesh("tomato", verts, grid(rows, cols), colors, mat)
    ob.location, ob.rotation_euler = (x0, y0, z), tilt
    return ob


def onion_slice(x0, y0, z, radius, seed, tilt, mat, rings=3):
    """Rings cut from one slice: flat on both sides, purple only on the skin of each."""
    verts, faces, colors, cols = [], [], [], 200
    section = profile([(0.0, 0.0), (0.0, 0.052), (0.5, 0.060), (1.0, 0.052), (1.0, 0.0), (0.5, -0.006), (0.0, 0.0)], 22)
    for k in range(rings):
        base, mid, thick = len(verts), radius * (1 - 0.27 * k), 0.062 - 0.008 * k
        shift = (0.02 * math.sin(seed + 3 * k), 0.02 * math.cos(seed * 2 + k))
        for s, h in section:
            for j in range(cols):
                t = TAU * j / cols
                r = (mid + (s - 1) * thick) * (1 + 0.075 * math.sin(2 * t + seed) + 0.03 * math.sin(3 * t + seed * 2 + k))
                lift = 0.020 * math.sin(2 * t + seed + k * 1.4) + 0.010 * math.sin(5 * t + k)
                verts.append((r * math.cos(t) + shift[0], r * math.sin(t) + shift[1], h + lift + 0.012 * (k % 2)))
                c = mix((0.74, 0.66, 0.66), (0.60, 0.34, 0.46), step(0.45, 0.86, s) * 0.7)
                colors.append(mix(c, (0.23, 0.014, 0.085), step(0.86, 0.97, s)))
        faces += [tuple(base + q for q in fc) for fc in grid(len(section), cols)]
    ob = add_mesh("onion", verts, faces, colors, mat)
    ob.location, ob.rotation_euler = (x0, y0, z), tilt
    return ob


def pickle(n, x0, y0, z, mat):
    rows, cols, h, verts, colors = 60, 240, 0.075, [], []
    outline = profile([(0, h), (0.93, h), (1, h * 0.8), (1, h * 0.2), (0.93, 0), (0, 0)], rows)
    for r, z0 in outline:
        for j in range(cols):
            t = TAU * j / cols
            x, y = r * math.cos(t), r * math.sin(t)
            rr = 0.36 * (1 + 0.045 * math.sin(2 * t + n) + 0.02 * fbm((x, y, n), 2, 5, n))
            cell = noise.voronoi(Vector((x * 8, y * 8, n * 3.0)))[0][0]
            pip = (1 - step(0.12, 0.24, cell)) * (1 - step(0.44, 0.62, r))
            c = mix((0.42, 0.40, 0.095), (0.27, 0.285, 0.040), step(0.3, 0.9, r + 0.3 * fbm((x, y, n), 4, 4, n)))
            c = mix(c, (0.52, 0.48, 0.20), 0.65 * pip)
            verts.append((x * rr, y * rr, z0 + 0.014 * math.sin(x * 25) + 0.03 * fbm((x, y, n), 2, 1.3, n)))
            colors.append(mix(c, (0.060, 0.085, 0.012), step(0.95, 0.995, r)))
    ob = add_mesh("pickle", verts, grid(rows, cols), colors, mat)
    ob.location, ob.rotation_euler = (x0, y0, z), (0.05 * math.sin(n * 2), 0.05 * math.cos(n), n)
    return ob


def dew(obs, count, mat):
    """Water beads on the greens: small domes on faces that look up or outwards."""
    verts, faces, rows, segs = [], [], 5, 10
    for ob in obs:
        ob.data.calc_loop_triangles()
        polys = ob.data.polygons
        for k in rng.integers(0, len(polys), count):
            p = polys[int(k)]
            n = p.normal if p.normal.z > 0 else -p.normal
            at, size, base = ob.matrix_basis @ p.center, rng.uniform(0.006, 0.017) * (1 + (rng.random() > 0.93) * 0.5), len(verts)
            turn = n.to_track_quat("Z", "Y").to_matrix()
            for i in range(rows):
                a = (i / (rows - 1)) * math.pi * 0.5
                for j in range(segs):
                    b = TAU * j / segs
                    verts.append(at + turn @ Vector((math.cos(a) * math.cos(b), math.cos(a) * math.sin(b), 0.62 * math.sin(a))) * size)
            faces += [tuple(base + q for q in fc) for fc in grid(rows, segs)]
    return add_mesh("dew", verts, faces, [(1, 1, 1)] * len(verts), mat)


def water():
    k = Look("water", Transmission_Weight=1.0, IOR=1.33, Roughness=0.02)
    return k.mat


# --- the stack ---------------------------------------------------------------------


def build(cut=False):
    """Bottom to top. With cut, the middle patty comes as two halves: layers["patty"] = [lower, upper]."""
    meat, raw, slice_, green = beef(), beef(inside=True), cheddar(), leaf()
    red, ring, sour = tomato_look(), onion_look(), pickle_look()
    bread, face, sesame = crust(), crumb(), seed_look()
    spots = [(-0.62, -0.52), (0.04, -0.72), (0.66, -0.44), (-0.60, 0.30), (0.48, 0.42), (0.0, 0.02)]
    stack = {
        "heel": bun_bottom(bread, face),
        "pickles": [pickle(n, x, y, 0.285 + 0.02 * (n % 2), sour) for n, (x, y) in enumerate(spots)],
        "patty-lower": [raised(ob, 0.365) for ob in [*patty(2.0, meat, raw), cheese(0.55, slice_, 3.0, lift=0.292)]],
        "patty": [raised(ob, 0.655) for ob in patty(9.0, meat, raw, 0.27, 1.03, cut)],
        "cheese": [raised(cheese(1.25, slice_, 8.0), 0.962)],
        "tomato": [
            tomato_slice(-0.44, -0.34, 0.985, 0.60, 0.3, 1.0, (0.03, -0.03, 0), red),
            tomato_slice(0.47, -0.32, 1.02, 0.58, 1.1, 2.4, (0.02, 0.06, 0), red),
            tomato_slice(0.02, 0.46, 1.01, 0.60, 2.0, 3.9, (-0.05, 0.0, 0), red),
            onion_slice(-0.50, -0.42, 1.125, 0.46, 0.4, (0.05, 0.02, 0), ring),
            onion_slice(0.46, -0.44, 1.165, 0.43, 2.1, (0.02, 0.07, 0), ring),
            onion_slice(0.10, 0.44, 1.150, 0.48, 3.6, (-0.06, 0.03, 0), ring),
        ],
        "lettuce": [raised(ob, 1.285 + 0.012 * n) for n, ob in enumerate(lettuce(green))],
        "sauce": [raised(sauce(sauce_look()), 1.350)],
        "crown": [raised(ob, 1.40) for ob in bun_top(bread, face, sesame)],
    }
    bpy.context.view_layer.update()
    wet = water()
    stack["lettuce"].append(dew(stack["lettuce"], 60, wet))
    stack["tomato"].append(dew(stack["tomato"][:3], 45, wet))
    return stack
