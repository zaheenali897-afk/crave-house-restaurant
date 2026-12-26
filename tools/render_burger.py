"""Renders the homepage burger: one whole picture and one transparent picture per layer, same camera.

Needs Blender's Python module (not part of the website):  pip install bpy==5.2.6   (Python 3.13)
Usage: python render_burger.py OUT_DIR [--size 1800] [--samples 200] [--only whole,crown,...]
"""
import argparse
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

args = argparse.ArgumentParser()
args.add_argument("out")
args.add_argument("--size", type=int, default=1800)
args.add_argument("--samples", type=int, default=200)
args.add_argument("--only", default="")
args = args.parse_args(sys.argv[1:])
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)
rng = np.random.default_rng(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# --- helpers -----------------------------------------------------------------


def fbm(p, octaves=4, scale=1.0, seed=0.0):
    v, a, f = 0.0, 0.5, scale
    for _ in range(octaves):
        v += a * noise.noise(Vector((p[0] * f + seed, p[1] * f - seed, p[2] * f + 2 * seed)))
        a, f = a * 0.5, f * 2.05
    return v


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def mesh(name, verts, faces, colors, material, z=0.0, shade=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    attr = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
    flat = np.ones((len(verts), 4), dtype=np.float32)
    flat[:, :3] = np.asarray(colors, dtype=np.float32)
    attr.data.foreach_set("color", flat.ravel())
    if shade:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    ob.location.z = z
    ob.data.materials.append(material)
    scene.collection.objects.link(ob)
    return ob


def grid_faces(rows, cols, wrap=True):
    faces = []
    span = cols if wrap else cols - 1
    for i in range(rows - 1):
        for j in range(span):
            k = (j + 1) % cols
            faces.append((i * cols + j, i * cols + k, (i + 1) * cols + k, (i + 1) * cols + j))
    return faces


def lathe(profile, cols, wobble):
    """profile: [(r, z)] from the top centre to the bottom centre. wobble(theta, r, z) -> (dr, dz)."""
    verts = []
    for r, z in profile:
        for j in range(cols):
            t = 2 * math.pi * j / cols
            dr, dz = wobble(t, r, z)
            verts.append(((r + dr) * math.cos(t), (r + dr) * math.sin(t), z + dz))
    return np.array(verts), grid_faces(len(profile), cols)


def resample(points, n):
    p = np.array(points, dtype=float)
    # Chaikin rounds the hand-drawn profile, then it is spaced evenly.
    for _ in range(3):
        q = [p[0]]
        for a, b in zip(p[:-1], p[1:]):
            q += [a * 0.75 + b * 0.25, a * 0.25 + b * 0.75]
        q.append(p[-1])
        p = np.array(q)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])], axis=1)


def material(name, rough=0.5, sss=0.0, sss_radius=(1, 0.3, 0.1), sss_scale=0.05, coat=0.0, coat_rough=0.1, bump=None,
             translucent=0.0, transmission=0.0, rough_noise=None, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    col = nt.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "col"
    nt.links.new(col.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = sss_radius
    b.inputs["Subsurface Scale"].default_value = sss_scale
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    b.inputs["Transmission Weight"].default_value = transmission
    b.inputs["Specular IOR Level"].default_value = spec
    coord = nt.nodes.new("ShaderNodeTexCoord")
    if bump:
        previous = None
        for scale, strength, detail in bump:
            n = nt.nodes.new("ShaderNodeTexNoise")
            n.inputs["Scale"].default_value = scale
            n.inputs["Detail"].default_value = detail
            nt.links.new(coord.outputs["Object"], n.inputs["Vector"])
            bp = nt.nodes.new("ShaderNodeBump")
            bp.inputs["Strength"].default_value = strength
            bp.inputs["Distance"].default_value = 0.02
            nt.links.new(n.outputs[0], bp.inputs["Height"])
            if previous:
                nt.links.new(previous.outputs[0], bp.inputs["Normal"])
            previous = bp
        nt.links.new(previous.outputs[0], b.inputs["Normal"])
        nt.links.new(previous.outputs[0], b.inputs["Coat Normal"])
    if rough_noise:
        scale, low, high = rough_noise
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 5
        nt.links.new(coord.outputs["Object"], n.inputs["Vector"])
        r = nt.nodes.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.35, 0.65
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = low, high
        nt.links.new(n.outputs[0], r.inputs["Value"])
        nt.links.new(r.outputs[0], b.inputs["Roughness"])
    if translucent:
        tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
        nt.links.new(col.outputs[0], tr.inputs["Color"])
        mx = nt.nodes.new("ShaderNodeMixShader")
        mx.inputs[0].default_value = translucent
        out = nt.nodes["Material Output"]
        nt.links.new(b.outputs[0], mx.inputs[1])
        nt.links.new(tr.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], out.inputs["Surface"])
    return m


# --- bread -------------------------------------------------------------------

BREAD = material("bread", 0.42, 0.18, (1, 0.45, 0.2), 0.05, 0.35, 0.22, [(9, 0.12, 6), (60, 0.10, 4)], rough_noise=(7, 0.32, 0.5))
CRUMB = material("crumb", 0.85, 0.25, (1, 0.5, 0.25), 0.05, bump=[(26, 0.6, 8), (90, 0.5, 5)])
SEED = material("seed", 0.38, 0.35, (1, 0.7, 0.4), 0.03, 0.15, 0.2, [(30, 0.1, 2)])

DARK, MID, PALE = np.array([0.20, 0.046, 0.008]), np.array([0.43, 0.130, 0.020]), np.array([0.74, 0.40, 0.135])


def crown(z):
    prof = resample([(0, 0.66), (0.30, 0.655), (0.62, 0.58), (0.88, 0.43), (1.03, 0.24), (1.05, 0.10), (0.98, 0.01), (0.90, 0.0), (0, 0.0)], 190)

    def wob(t, r, zz):
        x, y = r * math.cos(t), r * math.sin(t)
        n = fbm((x, y, zz), 3, 1.3, 3.1)
        fine = fbm((x, y, zz), 3, 7, 9.0)
        return 0.05 * n * min(1, r * 2) + 0.006 * fine, 0.05 * n + 0.006 * fine

    v, f = lathe(prof, 380, wob)
    cols = []
    for x, y, zz in v:
        n = fbm((x, y, zz), 5, 2.2, 1.7)
        fine = fbm((x, y, zz), 4, 14, 5.0)
        t = smooth(0.0, 0.17, zz + 0.10 * n)
        c = mix(PALE, MID, t)
        c = mix(c, DARK, smooth(0.22, 0.64, zz + 0.30 * n) * 0.85)
        c = c * (1 + 0.30 * fine)
        cols.append(c)
    obs = [mesh("crown", v, f, cols, BREAD, z)]
    obs += seeds(v, prof, z)
    return obs


def seeds(v, prof, z):
    """Sesame, laid along the surface and spaced so none overlap."""
    cols, picked, tries = 380, [], 0
    while len(picked) < 210 and tries < 9000:
        tries += 1
        rho = math.sqrt(rng.random()) * 1.0
        t = rng.random() * 2 * math.pi
        row = int(np.argmin(np.abs(prof[:100, 0] - rho)))
        if prof[row, 1] < 0.17 or rng.random() > smooth(0.12, 0.36, prof[row, 1]):
            continue
        j = int(t / (2 * math.pi) * cols) % cols
        p = v[row * cols + j]
        if any(np.linalg.norm(p - q[0]) < 0.066 for q in picked):
            continue
        a, b = v[min(row + 1, len(prof) - 1) * cols + j] - v[max(row - 1, 0) * cols + j], v[row * cols + (j + 1) % cols] - p
        n = np.cross(a, b)
        n = n / (np.linalg.norm(n) + 1e-9)
        picked.append((p, n if n[2] > 0 else -n))
    verts, faces, colors = [], [], []
    rows, segs = 9, 14
    for p, n in picked:
        base = len(verts)
        rot = Vector(n).to_track_quat("Z", "Y").to_matrix() @ Matrix.Rotation(rng.random() * 6.28, 3, "Z")
        tilt = Matrix.Rotation(rng.normal(0, 0.14), 3, "X")
        s = rng.uniform(0.85, 1.15)
        tone = mix((0.93, 0.80, 0.55), (0.80, 0.53, 0.24), rng.random() ** 2)
        for i in range(rows):
            u = math.pi * i / (rows - 1)
            for k in range(segs):
                w = 2 * math.pi * k / segs
                x = math.cos(u)
                fat = math.sin(u) * (1 - 0.28 * x)
                q = Vector((0.036 * x, 0.0195 * fat * math.cos(w), 0.0115 * fat * math.sin(w))) * s
                verts.append(np.array(rot @ tilt @ q) + p + n * 0.005)
                colors.append(tone * (0.9 + 0.1 * abs(x)))
        faces += [tuple(base + q for q in fc) for fc in grid_faces(rows, segs)]
    return [mesh("seeds", verts, faces, colors, SEED, z)]


def heel(z):
    prof = resample([(0, 0.27), (0.86, 0.27), (0.97, 0.262), (1.035, 0.20), (1.045, 0.11), (0.99, 0.02), (0.88, 0.0), (0, 0.0)], 150)

    def wob(t, r, zz):
        x, y = r * math.cos(t), r * math.sin(t)
        n = fbm((x, y, zz), 3, 1.5, 21)
        cut = fbm((x, y, 0), 5, 16, 4) * (0.03 if zz > 0.24 and r < 0.97 else 0.004)
        return 0.04 * n * min(1, r * 2), 0.012 * n + cut

    v, f = lathe(prof, 380, wob)
    cols = []
    for x, y, zz in v:
        r = math.hypot(x, y)
        n = fbm((x, y, zz), 5, 3, 1.1)
        fine = fbm((x, y, zz), 4, 18, 2.0)
        if zz > 0.225 and r < 0.99:
            toast = np.clip(0.45 + 1.5 * n + 0.9 * fine + 0.5 * smooth(0.7, 0.97, r), 0, 1)
            c = mix((0.90, 0.70, 0.41), (0.50, 0.22, 0.06), toast)
        else:
            c = mix(PALE, MID, smooth(-0.02, 0.09, 0.19 - zz + 0.10 * n)) * (1 + 0.25 * fine)
        cols.append(c)
    return [mesh("heel", v, f, cols, CRUMB, z)]


# --- meat and cheese ---------------------------------------------------------

MEAT = material("meat", 0.4, 0.10, (1, 0.25, 0.1), 0.03, 0.55, 0.16, [(34, 0.75, 9), (110, 0.45, 6)], rough_noise=(11, 0.22, 0.62))
CHEESE = material("cheese", 0.30, 0.55, (1, 0.42, 0.08), 0.10, 0.30, 0.18, [(5, 0.05, 2)])


def patty(z, seed, radius=1.06, height=0.23):
    h = height
    prof = resample([(0, h), (0.86, h), (0.99, h * 0.92), (1.02, h * 0.55), (0.99, h * 0.16), (0.9, 0), (0, 0)], 150)
    prof[:, 0] *= radius

    def wob(t, r, zz):
        x, y = r * math.cos(t), r * math.sin(t)
        edge = smooth(0.75, 1.0, r)
        lump = noise.voronoi(Vector((x * 7 + seed, y * 7, zz * 9)))[0]
        crag = 0.5 - min(1.0, lump[0] * 1.5)
        big = fbm((x, y, zz), 3, 2.4, seed)
        fine = fbm((x, y, zz), 5, 13, seed + 3)
        return edge * (0.09 * big + 0.055 * crag + 0.035 * fine), 0.030 * crag + 0.032 * fine + 0.02 * big

    v, f = lathe(prof, 520, wob)
    cols = []
    for x, y, zz in v:
        n = fbm((x, y, zz), 5, 5, seed + 8)
        fine = fbm((x, y, zz), 4, 22, seed + 2)
        side = 1 - abs(zz / h - 0.5) * 2
        c = mix((0.125, 0.038, 0.014), (0.030, 0.010, 0.005), np.clip(0.42 + 1.8 * n, 0, 1))
        c = mix(c, (0.25, 0.082, 0.034), np.clip(0.55 * side + 1.4 * fine, 0, 0.75))
        cols.append(c)
    return [mesh("patty", v, f, cols, MEAT, z)]


def cheese(z, turn, half=0.98, seed=1.0):
    """A square slice, molten where it leaves the meat: it bends over the edge and hangs."""
    n, edge, bend = 170, 1.0, 0.11
    lin = np.linspace(-half, half, n)
    verts, cols = [], []
    for a in lin:
        for b in lin:
            p = 6.0  # rounds the corners of the square
            k = (abs(a / half) ** p + abs(b / half) ** p) ** (1 / p)
            m = max(abs(a / half), abs(b / half), 1e-6)
            x, y = a * m / max(k, 1e-6), b * m / max(k, 1e-6)
            r, t = math.hypot(x, y), math.atan2(y, x) + turn
            rim = edge + 0.05 * fbm((math.cos(t), math.sin(t), 0), 3, 1.6, seed)
            over = max(0.0, r - rim)
            stretch = 1.0 + 0.45 * fbm((math.cos(t) * 2, math.sin(t) * 2, 0), 2, 1.4, seed + 6)
            over *= stretch
            if over <= 0:
                rr, zz = r, 0.012 * fbm((x, y, 0), 3, 2.6, seed)
            else:
                ang = min(over / bend, 1.42)
                rest = max(0.0, over - bend * 1.42)
                rr = rim + bend * math.sin(ang) + rest * 0.15
                zz = -bend * (1 - math.cos(ang)) - rest * 0.98
            verts.append((rr * math.cos(t), rr * math.sin(t), zz))
            cols.append(mix((0.92, 0.25, 0.006), (0.84, 0.18, 0.004), np.clip(0.5 + fbm((x, y, 0), 3, 3, seed), 0, 1)))
    ob = mesh("cheese", verts, grid_faces(n, n, False), cols, CHEESE, z)
    so = ob.modifiers.new("thick", "SOLIDIFY")
    so.thickness, so.offset = 0.034, 1
    bv = ob.modifiers.new("soft", "BEVEL")
    bv.width, bv.segments, bv.limit_method = 0.012, 3, "ANGLE"
    return [ob]


# --- garden ------------------------------------------------------------------

LEAF = material("leaf", 0.42, 0.0, coat=0.12, coat_rough=0.25, bump=[(7, 0.7, 5), (24, 0.35, 4)], translucent=0.5)
TOMATO = material("tomato", 0.16, 0.45, (1, 0.2, 0.08), 0.07, 0.6, 0.06, [(24, 0.10, 4)])
ONION = material("onion", 0.2, 0.55, (0.9, 0.6, 0.7), 0.06, 0.4, 0.1, [(20, 0.06, 2)], translucent=0.15)
PICKLE = material("pickle", 0.2, 0.5, (0.5, 0.8, 0.15), 0.05, 0.55, 0.08, [(30, 0.18, 4)])
SAUCE = material("sauce", 0.16, 0.4, (1, 0.5, 0.25), 0.05, 0.5, 0.06, [(6, 0.05, 2)])


def lettuce(z):
    obs = []
    for leaf in range(3):
        rows, cols, seed = 74, 900, leaf * 11.3
        verts, colors = [], []
        reach = 1.20 - 0.05 * leaf
        for i in range(rows):
            u = i / (rows - 1)
            for j in range(cols):
                t = 2 * math.pi * j / cols
                ct, st = math.cos(t), math.sin(t)
                frill = smooth(0.62, 1.0, u)
                a = fbm((ct * 3.4, st * 3.4, seed), 2, 1.5, seed)
                r = u * (reach + 0.13 * fbm((ct * 1.6, st * 1.6, 1), 3, 1.6, seed + 4))
                phase = 13 * t + 13 * a + leaf * 2.1
                fine = 33 * t + 24 * a + leaf
                zz = frill * (0.085 * math.sin(phase) + 0.030 * math.sin(fine)) * (0.55 + 1.5 * abs(a))
                zz += 0.03 * fbm((r * ct, r * st, seed), 3, 3, seed) - 0.07 * smooth(0.80, 1.0, u) - 0.035 * leaf
                r += frill * (0.062 * math.cos(phase + 0.8) + 0.024 * math.cos(fine))
                verts.append((r * ct, r * st, zz))
                rib = max(0.0, 1 - 9 * abs(math.sin(t * 4 + leaf + 0.6 * a))) * (1 - u)
                c = mix((0.60, 0.70, 0.20), (0.17, 0.40, 0.030), smooth(0.62, 1.05, u + 0.45 * a))
                c = mix(c, (0.62, 0.72, 0.32), 0.7 * rib)
                colors.append(c * (1 + 0.28 * fbm((r * ct, r * st, 0), 4, 9, seed)))
        obs.append(mesh("lettuce", verts, grid_faces(rows, cols), colors, LEAF, z))
    return obs


def tomato_slice(x0, y0, z, radius, spin, seed, tilt):
    rows, cols, h = 120, 300, 0.10
    prof = resample([(0, h), (0.92, h), (0.99, h * 0.85), (1.0, h * 0.5), (0.99, h * 0.15), (0.92, 0), (0, 0)], rows)
    verts, colors = [], []
    for r, zz in prof:
        for j in range(cols):
            t = 2 * math.pi * j / cols
            wob = 1 + 0.05 * math.sin(3 * t + seed) + 0.025 * math.sin(5 * t + 2 * seed)
            top = zz > h * 0.8
            lobes = 6
            wedge = abs(math.sin(lobes / 2 * (t + spin) + 0.25 * math.sin(3 * t + seed)))
            pocket = smooth(0.30, 0.52, wedge) * smooth(0.24, 0.36, r) * (1 - smooth(0.74, 0.83, r))
            q = (r * math.cos(t) * 13, r * math.sin(t) * 13, seed)
            cell = noise.voronoi(Vector(q))[0][0]
            seed_spot = pocket * (1 - smooth(0.16, 0.27, cell))
            c = mix((0.72, 0.060, 0.022), (0.83, 0.17, 0.07), np.clip(0.4 + fbm((r * math.cos(t), r * math.sin(t), seed), 4, 7, seed), 0, 1))
            c = mix(c, (0.52, 0.035, 0.012), 0.8 * pocket)
            c = mix(c, (0.86, 0.62, 0.24), 0.9 * seed_spot)
            c = mix(c, (0.90, 0.38, 0.20), 0.55 * (1 - smooth(0.02, 0.17, r)))
            c = mix(c, (0.55, 0.012, 0.006), smooth(0.90, 0.965, r))
            dip = (-0.020 * pocket + 0.018 * seed_spot) if top else 0
            verts.append((r * radius * wob * math.cos(t), r * radius * wob * math.sin(t), zz + dip))
            colors.append(c)
    ob = mesh("tomato", verts, grid_faces(rows, cols), colors, TOMATO, z)
    ob.location = (x0, y0, z)
    ob.rotation_euler = tilt
    return ob


def tomatoes(z):
    return [
        tomato_slice(-0.42, -0.36, z, 0.60, 0.3, 1.0, (0.03, -0.03, 0)),
        tomato_slice(0.47, -0.30, z + 0.045, 0.58, 1.1, 2.4, (0.02, 0.07, 0)),
        tomato_slice(0.02, 0.44, z + 0.03, 0.60, 2.0, 3.9, (-0.05, 0.0, 0)),
    ]


def onion_ring(x0, y0, z, radius, seed, tilt):
    rows, cols = 26, 220
    verts, colors = [], []
    for i in range(rows):
        a = 2 * math.pi * i / rows
        for j in range(cols):
            t = 2 * math.pi * j / cols
            w = 1 + 0.07 * math.sin(2 * t + seed) + 0.03 * math.sin(5 * t + seed * 2)
            r = radius * w + 0.040 * math.cos(a)
            verts.append((r * math.cos(t), r * math.sin(t), 0.032 * math.sin(a) + 0.022 * math.sin(3 * t + seed)))
            colors.append(mix((0.80, 0.70, 0.74), (0.30, 0.020, 0.11), smooth(0.1, 0.9, math.cos(a))))
    faces = grid_faces(rows, cols)
    faces += [((rows - 1) * cols + j, (rows - 1) * cols + (j + 1) % cols, (j + 1) % cols, j) for j in range(cols)]
    ob = mesh("onion", verts, faces, colors, ONION, z)
    ob.location, ob.rotation_euler = (x0, y0, z), tilt
    return ob


def onions(z):
    spots = [(-0.50, -0.44, 0.37), (0.34, -0.55, 0.40), (0.55, 0.16, 0.34), (-0.52, 0.32, 0.42), (0.06, 0.06, 0.30), (-0.10, -0.62, 0.27)]
    return [onion_ring(x, y, z + 0.02 * (n % 3), r, n * 1.7, (0.05 * math.sin(n), 0.05 * math.cos(n * 2), 0)) for n, (x, y, r) in enumerate(spots)]


def pickles(z):
    obs = []
    for n, (x, y) in enumerate([(-0.60, -0.50), (0.02, -0.74), (0.62, -0.46), (-0.48, 0.30), (0.42, 0.34), (-0.02, -0.12)]):
        rows, cols, h = 60, 240, 0.075
        prof = resample([(0, h), (0.93, h), (1, h * 0.8), (1, h * 0.2), (0.93, 0), (0, 0)], rows)
        verts, colors = [], []
        for r, zz in prof:
            for j in range(cols):
                t = 2 * math.pi * j / cols
                wave = 0.012 * math.sin(r * math.cos(t) * 26)
                rr = 0.36 * r * (1 + 0.03 * math.sin(2 * t + n))
                cell = noise.voronoi(Vector((r * math.cos(t) * 9, r * math.sin(t) * 9, n * 3.0)))[0][0]
                spot = (1 - smooth(0.12, 0.25, cell)) * (1 - smooth(0.42, 0.62, r))
                c = mix((0.46, 0.50, 0.10), (0.30, 0.37, 0.045), smooth(0.3, 0.9, r))
                c = mix(c, (0.68, 0.66, 0.30), 0.7 * spot)
                c = mix(c, (0.065, 0.12, 0.012), smooth(0.90, 0.97, r))
                verts.append((rr * math.cos(t), rr * math.sin(t), zz + wave))
                colors.append(c)
        ob = mesh("pickle", verts, grid_faces(rows, cols), colors, PICKLE, z)
        ob.location = (x, y, z + 0.018 * (n % 2))
        ob.rotation_euler = (0.05 * math.sin(n * 2), 0.05 * math.cos(n), n)
        obs.append(ob)
    return obs


def sauce(z):
    rows, cols = 90, 720
    verts, colors = [], []
    for i in range(rows):
        u = i / (rows - 1)
        for j in range(cols):
            t = 2 * math.pi * j / cols
            ct, st = math.cos(t), math.sin(t)
            drip = max(0.0, fbm((ct * 2.6, st * 2.6, 4), 2, 1.9, 8.2) + 0.05) * 1.05
            edge = 0.99 + 0.05 * fbm((ct, st, 0), 3, 2, 3)
            length = u * (edge + 0.05 + drip)
            over = max(0.0, length - edge)
            bend = 0.08
            if over <= 0:
                r, zz = length, 0.02 * fbm((length * ct, length * st, 1), 3, 2.6, 6)
            else:
                ang = min(over / bend, 1.45)
                rest = max(0, over - bend * 1.45)
                r, zz = edge + bend * math.sin(ang) + 0.05 * rest, -bend * (1 - math.cos(ang)) - rest
            verts.append((r * ct, r * st, zz))
            colors.append((0.80, 0.27, 0.085))
    ob = mesh("sauce", verts, grid_faces(rows, cols), colors, SAUCE, z)
    so = ob.modifiers.new("thick", "SOLIDIFY")
    so.thickness, so.offset = 0.045, 1
    sm = ob.modifiers.new("round", "SMOOTH")
    sm.factor, sm.iterations = 0.6, 8
    return [ob]


# --- stack, bottom to top ------------------------------------------------------

layers = {
    "heel": heel(0.0),
    "pickles": pickles(0.275),
    "patty-lower": patty(0.36, 2.0) + cheese(0.605, 0.55, seed=3.0),
    "patty": patty(0.64, 9.0, 1.05),
    "cheese": cheese(0.885, 1.20, seed=8.0),
    "tomato": tomatoes(0.92) + onions(1.07),
    "lettuce": lettuce(1.25),
    "sauce": sauce(1.31),
    "crown": crown(1.36),
}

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
