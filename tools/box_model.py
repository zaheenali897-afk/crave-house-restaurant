"""The takeaway box: a kraft clamshell with a printed mark, and greaseproof paper. Built from code, for bake.py."""
import math

import bpy
from mathutils import Matrix, Vector, noise

from food_model import Look, add_mesh, fbm, grid


def between(a, b, t):
    return a + (b - a) * t


# --- the box ---------------------------------------------------------------------

RIM, FOOT, HIGH, LID, CARD = 1.42, 1.16, 0.74, 1.30, 0.028


def board(name, color, dark):
    """Kraft card: long fibres, darker specks, no shine."""
    k = Look(name, Specular_IOR_Level=0.25, Subsurface_Weight=0.05, Subsurface_Scale=0.02)
    c = k.blend(color, dark, k.span(k.noise(5, 9, 0.7), 0.40, 0.72, 0, 0.7))
    c = k.blend(c, tuple(v * 0.42 for v in dark), k.span(k.noise(85, 4, 0.7), 0.60, 0.76, 0, 0.6))
    c = k.blend(c, tuple(min(1, v * 1.35) for v in color), k.span(k.noise(55, 6, 0.7), 0.60, 0.78, 0, 0.5))
    k.bump(k.noise(2.6, 4), 0.22, 0.04)
    k.bump(k.noise(130, 5, 0.7), 0.30, 0.004)
    return k.done(c, k.span(k.noise(20), 0.3, 0.7, 0.70, 0.92))


KRAFT = board("kraft", (0.46, 0.265, 0.125), (0.33, 0.175, 0.075))
INNER = board("kraft inside", (0.56, 0.355, 0.185), (0.44, 0.25, 0.115))


def square(half, corner, z, steps=9, side=26):
    """A square with rounded corners, evenly wound."""
    ring = []
    for q in range(4):
        cx, cy = ((1, 1), (-1, 1), (-1, -1), (1, -1))[q]
        a0 = q * math.pi / 2
        arc = [(cx * (half - corner) + corner * math.cos(a0 + i / steps * math.pi / 2), cy * (half - corner) + corner * math.sin(a0 + i / steps * math.pi / 2)) for i in range(steps + 1)]
        ring += arc
        nx, ny = ((-1, 1), (-1, -1), (1, -1), (1, 1))[q]
        end, start = arc[-1], (nx * (half - corner) + corner * math.cos(a0 + math.pi / 2), ny * (half - corner) + corner * math.sin(a0 + math.pi / 2))
        ring += [(between(end[0], start[0], i / side), between(end[1], start[1], i / side)) for i in range(1, side)]
    return [(x, y, z) for x, y in ring]


def tray(name, small, large, height, outside, inside, lip=0.05):
    """An open box: floor, four leaning walls and a turned-out edge."""
    rings = [square(small * u, 0.12 * u, 0.0) for u in (0.002, 0.35, 0.7, 0.93, 1.0)]
    rings += [square(between(small, large, u), 0.12 + 0.05 * u, height * u) for u in (0.03, 0.2, 0.4, 0.6, 0.8, 0.97, 1.0)]
    if lip:
        rings += [square(large + lip * u, 0.17 + 0.04 * u, height + 0.008 * u) for u in (0.4, 1.0)]
    verts = []
    for ring in rings:
        for x, y, z in ring:
            bow = 0.020 * fbm((x, y, z), 3, 0.9, 4)  # card is never quite flat
            verts.append((x * (1 + bow), y * (1 + bow), z + 0.6 * bow * (z > 0)))
    ob = add_mesh(name, verts, grid(len(rings), len(rings[0])), [(1, 1, 1)] * len(verts), outside)
    ob.data.materials.append(inside)
    thick = ob.modifiers.new("card", "SOLIDIFY")
    thick.thickness, thick.offset, thick.material_offset = CARD, -1, 1
    thick.use_rim_only = False
    edge = ob.modifiers.new("edge", "BEVEL")
    edge.width, edge.segments, edge.limit_method = 0.006, 2, "ANGLE"
    return ob


base = tray("tray", FOOT, RIM, HIGH, KRAFT, INNER)
lid = tray("lid", FOOT + 0.04, RIM + 0.01, LID, KRAFT, INNER, lip=0.045)


def print_mark(parent, where, turn, size, color=(0.50, 0.012, 0.018)):
    """The house mark, printed on the card: a crown over three layers."""
    ink = Look("ink", Specular_IOR_Level=0.25, Roughness=0.75)
    mat = ink.done(ink.blend(color, (0.34, 0.12, 0.05), ink.span(ink.noise(70, 5, 0.7), 0.60, 0.72, 0, 0.7)))
    shapes = [[(-0.5, 0.08), (0.5, 0.08), (0.0, 0.46)]] + [[(-0.5, y), (0.5, y), (0.5, y - 0.105), (-0.5, y - 0.105)] for y in (-0.02, -0.19, -0.36)]
    verts, faces = [], []
    for shape in shapes:
        faces.append(tuple(range(len(verts), len(verts) + len(shape))))
        verts += [(x * size, y * size, 0) for x, y in shape]
    ob = add_mesh("mark", verts, faces, [color] * len(verts), mat)
    ob.parent = parent
    ob.matrix_local = Matrix.Translation(where) @ turn
    return ob


# on the front wall, following its lean
lean = math.atan2(RIM - FOOT, HIGH)
print_mark(base, (0, -(FOOT + RIM) / 2 - 0.012, HIGH * 0.50), Matrix.Rotation(math.pi / 2 + lean, 4, "X"), 0.40)


def liner():
    """Greaseproof paper, pressed into the tray by the burger, its corners standing up."""
    k = Look("paper", Specular_IOR_Level=0.35)
    k.bump(k.noise(3.4, 5, 0.6, 1.4), 0.8, 0.06)
    k.bump(k.noise(11, 6, 0.6, 0.8), 0.45, 0.02)
    c = k.blend((0.80, 0.70, 0.56), (0.62, 0.48, 0.31), k.span(k.noise(3, 6), 0.4, 0.75, 0, 0.6))
    c = k.blend(c, (0.60, 0.38, 0.17), k.span(k.noise(1.9, 4), 0.58, 0.72, 0, 0.35))  # grease
    mat = k.done(c, k.span(k.noise(9), 0.3, 0.7, 0.42, 0.7), 0.25)
    n, verts = 150, []
    for i in range(n):
        for j in range(n):
            x, y = (i / (n - 1) * 2 - 1) * 1.50, (j / (n - 1) * 2 - 1) * 1.50
            a, b = x * math.cos(0.62) - y * math.sin(0.62), x * math.sin(0.62) + y * math.cos(0.62)
            far = max(abs(a), abs(b))
            fold = noise.ridged_multi_fractal(Vector((a * 1.5, b * 1.5, 2)), 1.0, 2.0, 4, 1.0, 2.0)
            climb = max(0.0, far - (FOOT - 0.10))
            wall = FOOT - 0.10 + climb * 0.36
            shrink = min(1.0, wall / max(far, 1e-6))
            verts.append((a * shrink, b * shrink, 0.045 + 0.022 * fold * (0.4 + climb * 2) + climb * 0.93))
    return add_mesh("paper", verts, grid(n, n, False), [(1, 1, 1)] * len(verts), mat)


paper = liner()
paper.parent = base
SEAT = 0.075  # the burger sits on the paper
