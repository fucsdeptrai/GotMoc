"""Upgrade one Re:Play clog in Blender 5.3 and bake a Draco GLB.

Run from got-moc:
    blender -b data/model3D/re-play.blend -t 6 --python-exit-code 1 \
        -P scripts/upgrade-re-play.py -- --output data/model3D/re-play-upgraded.glb

Add --blend /path/to/re-play-upgraded.blend to save the procedural scene too.
The source meshes use local +X toward the toe, -Y on the lateral side, and +Z
up. The strap UVs are a single rectangular island with U heel-to-toe and V
lateral-to-medial. Model units come from the source scene unless overridden.
"""
import argparse
from contextlib import contextmanager
from runpy import run_path
from math import ceil, cos, pi, radians, sin, sqrt
from pathlib import Path
import json
import struct
import sys
import tempfile

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import (
    barycentric_transform, convex_hull_2d, delaunay_2d_cdt, interpolate_bezier,
)


# Input and output
WOOD_OBJECT = "01 · Đế gỗ"
BLACK_OBJECT = "02 · Quai da đen dập vân"
BROWN_OBJECT = "10 · Quai da nâu vân cá sấu"
STRAP_UV = "Mặt quai"
WOOD_TOP_UV = "Gỗ · mặt trên"
WOOD_TOP_IMAGE = "re-play-go-mat-tren"
TATTOO_UV = "Gỗ · mặt bên"
TATTOO_IMAGE = "re-play-hoa-van-muc"  # Packed grayscale image, white = ink
SOURCE_UNIT_METRES = None
OUTPUT = Path(__file__).resolve().parents[1] / "data/model3D/re-play-upgraded.glb"

# Millimetres and strap UV positions
LEATHER_THICKNESS = 2.5
LEATHER_BEVEL = 0.4
STRAP_INSET = 1.15  # Leather ends sit just inside the wood
# Lateral and medial edge centre X, widths, arch height, and forward bow.
# Opposing slopes let the vamp tuck under the instep and cross over the toe band.
BLACK_PATH = (6.5, 50, 32, 30, 67, 19)
BLACK_SIDE_DEPTH = (18, 10)
CROC_PATH = (75.5, 53, 34, 30, 44, 0)
LEOPARD_PATH = (79, 92, 27, 29, 35, 3)
EYELET_OUTER, EYELET_INNER = 12, 7.4
INSTEP_EYELETS = ((0.56, 0.157), (0.57, 0.278), (0.55, 0.855))
STUD_DIAMETER, STUD_SPACING = 2.3, 8.5
STUD_ROW_U, STUD_ROW_V = 0.087, (0.055, 0.945)
OVAL_SIZE = (25.5, 41, 2.7)  # Heel-to-toe, across the strap, thickness
OVAL_UV = (0.51, 0.51)
TRIM_EYELET_OUTER, TRIM_EYELET_INNER = 7, 4
TOE_BUCKLE_EYELET = (0.53, 0.57)
TRIM_EYELETS = ((0.53, 0.33), (0.53, 0.45), TOE_BUCKLE_EYELET, (0.53, 0.815))
STAR_DIAMETER, CROSS_DIAMETER = 33, 34.5
STAR_UV, CROSS_UV = (0.47, 0.364), (0.53, 0.259)
OUTSOLE_THICKNESS, OUTSOLE_CONTACT_RISE = 3, 2.35
SOLE_LENGTH_SCALE = 0.95
# Longitudinal stations from heel to toe with their transverse scale.
SOLE_WIDTH_PROFILE = (
    (0.00, 1.00), (0.18, 1.00), (0.31, 1.03), (0.47, 1.085),
    (0.58, 1.05), (0.73, 1.018), (0.86, 1.02), (0.94, 0.985),
    (0.985, 1.12), (1.00, 1.12),
)
TRIANGLE_LIMIT = 45_000
WOOD_TRIANGLES = 13_000
TEXTURE_SIZE = {"Mat_Walnut_Wood_Tattoo": 1024, "Mat_Brown_Croc_Leather": 768}
DEFAULT_TEXTURE_SIZE = 512

ASSET_SCENE = "Re:Play · Upgraded"
GENERATED = "re_play_upgrade"
UP = Vector((0, 0, 1))
RIGHT = Vector((1, 0, 0))
BAKER_PATH = Path(__file__).with_name("bake-showcase.py")


def mm(value):
    return value / 1000


def log(message):
    print(f"[Re:Play] {message}", flush=True)


def srgb(hex_code):
    def linear(channel):
        return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4

    return tuple(linear(int(hex_code[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1,)


class Shader:
    """Small wrapper for wiring named nodes and keeping the graph readable."""

    def __init__(self, name, **settings):
        self.material = bpy.data.materials.new(name)
        self.material[GENERATED] = name
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.bsdf = self.tree.nodes["Principled BSDF"]
        self.bsdf.location = (980, 350)
        self.tree.nodes["Material Output"].location = (1260, 350)
        self.rows = {}
        for key, value in settings.items():
            self.feed(value, self.bsdf.inputs[key.replace("_", " ")])

    def feed(self, value, target):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, target)
        else:
            target.default_value = value

    def node(self, kind, label, column, inputs=None):
        node = self.tree.nodes.new("ShaderNode" + kind)
        node.label = label
        row = self.rows.get(column, 0)
        node.location = (-950 + column * 220, 450 - row * 275)
        self.rows[column] = row + 1
        for key, value in (inputs or {}).items():
            self.feed(value, node.inputs[key])
        return node

    def set(self, name, value):
        self.feed(value, self.bsdf.inputs[name])

    def math(self, operation, a, b, column, label):
        node = self.node("Math", label, column, {0: a, 1: b})
        node.operation = operation
        return node.outputs[0]

    def vector_scale(self, source, scale, column, label):
        node = self.node("VectorMath", label, column, {0: source, 1: scale})
        node.operation = "MULTIPLY"
        return node.outputs["Vector"]

    def ramp(self, source, stops, column, label, interpolation="EASE"):
        node = self.node("ValToRGB", label, column, {"Fac": source})
        node.color_ramp.interpolation = interpolation
        for index, (position, color) in enumerate(stops):
            elements = node.color_ramp.elements
            stop = elements[index] if index < 2 else elements.new(position)
            stop.position, stop.color = position, color
        return node.outputs["Color"]

    def remap(self, source, low, high, column, label, bounds=(0, 1)):
        return self.node("MapRange", label, column, {
            "Value": source, "From Min": bounds[0], "From Max": bounds[1],
            "To Min": low, "To Max": high,
        }).outputs["Result"]

    def noise(self, source, scale, column, label, detail=2):
        return self.node("TexNoise", label, column, {
            "Vector": source, "Scale": scale, "Detail": detail,
        })

    def voronoi(self, source, scale, feature, column, label, randomness=1, dimensions="3D"):
        node = self.node("TexVoronoi", label, column)
        node.voronoi_dimensions = dimensions
        node.feature = feature
        self.feed(source, node.inputs["Vector"])
        node.inputs["Scale"].default_value = scale
        node.inputs["Randomness"].default_value = randomness
        return node.outputs["Distance"]

    def color_mix(self, operation, factor, a, b, column, label):
        node = self.node("MixRGB", label, column, {0: factor, 1: a, 2: b})
        node.blend_type = operation
        return node.outputs[0]

    def bump(self, height, strength, distance, column, label, invert=False):
        node = self.node("Bump", label, column, {
            "Height": height, "Strength": strength, "Distance": mm(distance),
        })
        node.invert = invert
        self.set("Normal", node.outputs[0])
        return node


def wood_material(tattoo, footbed_scan):
    g = Shader("Mat_Walnut_Wood_Tattoo", Coat_Weight=0.25, Coat_Roughness=0.20)
    coord = g.node("TexCoord", "Wood dimensions", 0).outputs["Generated"]
    fibers = g.vector_scale(coord, (3.2, 35, 18), 1, "Heel-to-toe grain")
    fine = g.vector_scale(coord, (7, 170, 82), 1, "Longitudinal pores")
    grain = g.noise(fibers, 1, 2, "Walnut growth", 4).outputs["Fac"]
    pores = g.noise(fine, 1, 2, "Fine pores", 2).outputs["Fac"]
    variation = g.color_mix("MIX", 0.22, grain, pores, 3, "Wood grain and pores")
    base = g.ramp(variation, [
        (0.28, srgb("5C351B")), (0.76, srgb("8C5832")),
    ], 4, "Honey walnut")
    if footbed_scan:
        footbed_uv = g.node("UVMap", "Original footbed UV", 0)
        footbed_uv.uv_map = WOOD_TOP_UV
        scan = g.node("TexImage", "Longitudinal grain from the reference", 2,
                      {"Vector": footbed_uv.outputs["UV"]})
        scan.image = footbed_scan
        normal = g.node("NewGeometry", "Wood surface orientation", 0).outputs["True Normal"]
        up = g.node("SeparateXYZ", "Footbed-facing surfaces", 2, {"Vector": normal}).outputs["Z"]
        mask = g.remap(up, 0, 0.68, 4, "Blend the reference grain on top", (0.35, 0.86))
        base = g.color_mix("MIX", mask, base, scan.outputs["Color"], 5, "Long walnut grain")
    uv = g.node("UVMap", "Original lateral artwork UV", 0)
    uv.uv_map = TATTOO_UV
    image = g.node("TexImage", "Packed Gothic tattoo mask", 1, {"Vector": uv.outputs["UV"]})
    image.image = tattoo
    image.extension = "CLIP"
    hard_mask = g.ramp(image.outputs["Color"], [
        (0.29, (0, 0, 0, 1)), (0.68, (1, 1, 1, 1)),
    ], 2, "Sharp ink mask")
    side = g.node("SeparateXYZ", "Lateral face selector", 1, {"Vector": coord}).outputs["Y"]
    lateral = g.remap(side, 1, 0, 2, "Fade at the lateral shoulder", (0.22, 0.38))
    mask = g.math("MULTIPLY", hard_mask, lateral, 4, "Ink only on lateral heel")
    # Divide the target ink by the wood so the multiply layer reaches the
    # intended near-black shade wherever the opaque mask is fully white.
    ink_gain = g.color_mix("DIVIDE", 1, srgb("0D0A08"), base, 5, "Ink to albedo ratio")
    g.set("Base Color", g.color_mix("MULTIPLY", mask, base, ink_gain, 7, "Multiply Gothic ink"))
    g.set("Roughness", g.remap(variation, 0.34, 0.44, 6, "Satin lacquer"))
    relief = g.bump(variation, 0.27, 0.075, 6, "Shallow wood pores")
    etched = g.bump(mask, 0.22, 0.045, 7, "Laser etching", invert=True)
    g.feed(relief.outputs[0], etched.inputs["Normal"])
    return g.material


def black_material():
    g = Shader("Mat_Black_Pebbled_Leather", Base_Color=srgb("161618"),
               Roughness=0.48, Specular_IOR_Level=0.5)
    uv = g.node("TexCoord", "Strap UV", 0).outputs["UV"]
    coords = g.vector_scale(uv, (0.48, 1.6, 1), 1, "Even-size pebble grain")
    pebble = g.voronoi(coords, 180, "F1", 2, "Pebbled leather", dimensions="2D")
    noise = g.noise(coords, 250, 2, "Pore variation", 2).outputs["Fac"]
    pebble = g.color_mix("MIX", 0.16, pebble, noise, 4, "Pebbles and pores")
    g.bump(pebble, 0.25, 0.18, 6, "Pebbled leather relief", invert=True)
    return g.material


def croc_material():
    g = Shader("Mat_Brown_Croc_Leather", Coat_Weight=0.14, Coat_Roughness=0.29)
    uv = g.node("TexCoord", "Strap UV", 0).outputs["UV"]
    coords = g.vector_scale(uv, (4.9, 17.7, 1), 1, "Rectangular scale proportions")
    wave = g.node("TexWave", "Directional distortion", 1, {
        "Vector": coords, "Scale": 0.86, "Distortion": 2.1, "Detail": 2,
    })
    wave.bands_direction = "Y"
    warped = g.node("VectorMath", "Warp scale edges", 2, {
        0: wave.outputs["Color"], 1: (0.15, 0.085, 0), 2: coords,
    })
    warped.operation = "MULTIPLY_ADD"
    edge = g.voronoi(warped.outputs[0], 1.0, "DISTANCE_TO_EDGE", 3, "Crocodile scale seams", 0.63, "2D")
    profile = g.remap(edge, 0, 1, 4, "Rounded raised scale", (0.023, 0.165))
    base = g.ramp(profile, [(0, srgb("4A2A18")), (1, srgb("7A492C"))], 5, "Saddle brown")
    worn = g.noise(coords, 7, 3, "Distressed patina", 3).outputs["Fac"]
    patina = g.remap(worn, 0.68, 1.17, 5, "Uneven saddle dye", (0.2, 0.8))
    g.set("Base Color", g.color_mix("MULTIPLY", 1, base, patina, 7, "Distressed saddle brown"))
    g.set("Roughness", g.remap(profile, 0.55, 0.28, 6, "Glaze on raised scales"))
    micro = g.noise(coords, 32, 4, "Scale pores").outputs["Fac"]
    relief = g.color_mix("MIX", 0.10, profile, micro, 6, "Scale body and pores")
    g.bump(relief, 0.55, 0.16, 7, "Embossed crocodile")
    return g.material


def leopard_material():
    g = Shader("Mat_Leopard_CalfHair", Roughness=0.78, Sheen_Weight=0.65,
               Sheen_Roughness=0.64, Sheen_Tint=srgb("D8C3A5"), Specular_IOR_Level=0.30)
    uv = g.node("TexCoord", "Trim UV", 0).outputs["UV"]
    coords = g.vector_scale(uv, (8.7, 33, 1), 1, "Small rounded leopard rosettes")
    spots = g.voronoi(coords, 1, "F1", 2, "Irregular rosettes", dimensions="2D")
    noise = g.noise(coords, 3.2, 2, "Broken rosette outlines").outputs["Fac"]
    spots = g.color_mix("MIX", 0.19, spots, noise, 4, "Break up spot edges")
    print_color = g.ramp(spots, [
        (0.13, srgb("825332")), (0.22, srgb("1E1610")),
        (0.34, srgb("1E1610")), (0.42, srgb("D8C3A5")),
    ], 5, "Brown-black rosettes on cream")
    u = g.node("SeparateXYZ", "Brown belt inset across the toe band", 1, {"Vector": uv}).outputs["X"]
    start = g.remap(u, 0, 1, 3, "Belt inner edge", (0.14, 0.19))
    end = g.remap(u, 1, 0, 3, "Belt outer edge", (0.80, 0.86))
    belt = g.math("MULTIPLY", start, end, 4, "Inset leather")
    leather = g.ramp(noise, [(0.2, srgb("2E1D15")), (0.8, srgb("4D3225"))], 5, "Brown belt leather")
    g.set("Base Color", g.color_mix("MIX", belt, print_color, leather, 6, "Brown belt on leopard trim"))
    hair = g.vector_scale(uv, (410, 138, 1), 3, "Short directional nap")
    nap = g.noise(hair, 1, 5, "Calf hair microstructure").outputs["Fac"]
    leather_uv = g.vector_scale(uv, (46, 210, 1), 2, "Fine grain on the brown insert")
    pebbles = g.voronoi(leather_uv, 1, "F1", 3, "Small leather pebbles", dimensions="2D")
    pebbles = g.remap(pebbles, 1, 0, 4, "Recessed channels between pebbles", (0.11, 0.64))
    height = g.color_mix("MIX", belt, nap, pebbles, 6, "Calf hair and pebbled leather")
    g.set("Roughness", g.remap(belt, 0.78, 0.62, 5, "Satin finish on the brown insert"))
    g.bump(height, 0.38, 0.089, 7, "Fine surface grain")
    return g.material


def hardware_materials():
    metal = Shader("Mat_Aged_Silver_Hardware", Base_Color=srgb("C8CCD0"),
                   Metallic=1, Roughness=0.26)
    coord = metal.node("TexCoord", "Metal coordinates in metres", 0).outputs["Object"]
    brushes = metal.vector_scale(coord, (0.24, 1.7, 0.42), 1, "Brushed silver direction")
    scratches = metal.noise(brushes, 4100, 3, "Fine brushing").outputs["Fac"]
    mounted = metal.node("NewGeometry", "Edge curvature", 1).outputs["Pointiness"]
    wear = metal.remap(mounted, 0.275, 0.234, 3, "Polished edge wear", (0.48, 0.57))
    metal.set("Roughness", wear)
    metal.bump(scratches, 0.13, 0.018, 6, "Fine brush marks")
    stone = Shader("Mat_Pavé_Rhinestone", Base_Color=srgb("E0E6EF"), Metallic=0.95, Roughness=0.10)
    coord = stone.node("TexCoord", "Facet coordinates in metres", 0).outputs["Object"]
    plane = stone.voronoi(coord, 2600, "F1", 2, "Microfacets for glints")
    stone.bump(plane, 0.18, 0.025, 5, "Polished crystal facets")
    rubber = Shader("Mat_Charcoal_Rubber", Base_Color=srgb("1C1D1E"), Roughness=0.83)
    coord = rubber.node("TexCoord", "Rubber coordinates in metres", 0).outputs["Object"]
    height = rubber.noise(coord, 2700, 2, "Fine rubber grain").outputs["Fac"]
    rubber.bump(height, 0.24, 0.06, 5, "Rubber surface")
    return metal.material, stone.material, rubber.material


class StrapSurface:
    """Read the original strap shape and UV mapping by intersecting its UV mesh."""

    def __init__(self, obj, transform):
        mesh = obj.data
        if STRAP_UV not in mesh.uv_layers:
            raise ValueError(f"{obj.name!r} requires the rectangular UV map {STRAP_UV!r}")
        self.uv_layers = {uv.name: uv.data for uv in mesh.uv_layers}
        # Refill any old eyelet openings in parameter space before cutting the
        # reference-sized holes. The input's UV positions still drive the shape.
        unique = {}
        for loop in mesh.loops:
            uv = self.uv_layers[STRAP_UV][loop.index].uv
            unique.setdefault(tuple(round(value, 7) for value in uv), loop.index)
        coordinates, _, tris, source_ids, _, _ = delaunay_2d_cdt(
            [Vector(uv) for uv in unique], [], [], 0, 1e-7,
        )
        source_loops = list(unique.values())
        self.domain = [coordinates[i] for i in convex_hull_2d(coordinates)]
        self.coordinates = [Vector((p.x, p.y, 0)) for p in coordinates]
        self.loops = [source_loops[ids[0]] for ids in source_ids]
        self.points = [transform @ mesh.vertices[mesh.loops[i].vertex_index].co for i in self.loops]
        self.tris = tris
        self.uv_tree = BVHTree.FromPolygons(self.coordinates, tris, all_triangles=True)

    def sample(self, uv):
        u, v = (max(1e-6, min(1 - 1e-6, n)) for n in uv)
        p = Vector((u, v, 1))
        hit, _, index, _ = self.uv_tree.ray_cast(p, -UP)
        if hit is None:
            hit, _, index, distance = self.uv_tree.find_nearest(Vector((u, v, 0)))
            if hit is None or distance > 0.035:
                raise ValueError(f"Strap UV is missing a surface at ({u:.3f}, {v:.3f})")
        vertices = self.tris[index]
        flat = [self.coordinates[i] for i in vertices]
        weights = barycentric_transform(hit, *flat, RIGHT, Vector((0, 1, 0)), UP)
        point = sum((self.points[i] * w for i, w in zip(vertices, weights)), Vector())
        return point, [self.loops[i] for i in vertices], weights

    def point(self, u, v):
        return self.sample((u, v))[0]

    def derivatives(self, u, v):
        def derivative(index):
            uv = [u, v]
            uv[index] = min(1, uv[index] + 0.006)
            a = self.point(*uv)
            right = uv[index]
            uv[index] = max(0, (u, v)[index] - 0.006)
            return (a - self.point(*uv)) / (right - uv[index])

        return derivative(0), derivative(1)

    def frame(self, uv, angle=0):
        du, dv = self.derivatives(*uv)
        normal = du.cross(dv).normalized()
        return Frame(self.point(*uv), du.normalized(), normal, angle)


class WoodFootprint:
    def __init__(self, mesh):
        points = [v.co.copy() for v in mesh.vertices]
        self.tree = BVHTree.FromPolygons(points, [tuple(p.vertices) for p in mesh.polygons])
        self.x_range = min(p.x for p in points), max(p.x for p in points)
        self.y_range = min(p.y for p in points), max(p.y for p in points)
        self.z_range = min(p.z for p in points), max(p.z for p in points)
        self.middle_y = sum(self.y_range) / 2

    def top(self, x, y):
        return self.tree.ray_cast(Vector((x, y, self.z_range[1] + mm(5))), -UP)[0]

    def bottom(self, x, y):
        return self.tree.ray_cast(Vector((x, y, self.z_range[0] - mm(5))), UP)[0]

    def side(self, x, z, medial):
        outward = Vector((0, 1 if medial else -1, 0))
        y = self.y_range[int(medial)] + outward.y * mm(6)
        return self.tree.ray_cast(Vector((x, y, z)), -outward)[0]

    def attachment(self, x, medial, side_depth):
        lo = self.middle_y
        hi = self.y_range[int(medial)] + mm(1) * (1 if medial else -1)
        for _ in range(16):
            mid = (lo + hi) / 2
            if self.top(x, mid) is None:
                hi = mid
            else:
                lo = mid
        point = self.top(x, lo + mm(1.2) * (-1 if medial else 1))
        if point is None:
            raise ValueError(f"No wood under strap attachment at X={x * 1000:.1f} mm")
        if not side_depth:
            return point
        side = self.side(x, point.z - mm(side_depth), medial)
        if side is None:
            raise ValueError(f"No sidewall under strap attachment at X={x * 1000:.1f} mm")
        return side


class CrossedStrap:
    """Re-fit the original band UVs to a slanted arch seated on the wood."""

    def __init__(self, source, footprint, path, edge_inset=(0, 0), keep_uv=True, side_depth=(0, 0)):
        self.source = source
        self.domain = source.domain
        self.uv_layers = source.uv_layers if keep_uv else {STRAP_UV: None}
        self.path = path
        self.edge_inset = edge_inset
        self.side_depth = side_depth
        self.footprint = footprint
        left, right, left_width, right_width, _, bow = path
        self.x_start = mm(min(left - left_width / 2, right - right_width / 2))
        x_end = mm(max(left + left_width / 2, right + right_width / 2) + max(0, bow))
        self.steps = max(2, ceil((x_end - self.x_start) / mm(1.5)))
        self.spacing = (x_end - self.x_start) / self.steps
        self.feet = [
            [footprint.attachment(self.x_start + i * self.spacing, medial, depth)
             for i in range(self.steps + 1)]
            for medial, depth in zip((False, True), side_depth)
        ]

    def point(self, u, v):
        left, right, left_width, right_width, height, bow = self.path
        arch = sin(pi * v)
        x = mm((1 - v) * (left + (u - 0.5) * left_width)
               + v * (right + (u - 0.5) * right_width) + bow * arch)
        t = (x - self.x_start) / self.spacing
        i = max(0, min(self.steps - 1, int(t)))
        a, b = [feet[i].lerp(feet[i + 1], t - i) for feet in self.feet]
        lateral = (1 - cos(pi * v)) / 2
        y = a.y + (b.y - a.y) * lateral
        # Recess the lower band at each crossover so the anchored ends
        # retain a visible leather seam after Solidify.
        y += mm(self.edge_inset[0] * (1 - lateral) ** 3 - self.edge_inset[1] * lateral ** 3)
        z = (1 - v) * a.z + v * b.z + mm(height * arch - STRAP_INSET)
        medial = v >= 0.5
        depth = self.side_depth[int(medial)]
        if depth:
            foot = b if medial else a
            top = foot.z + mm(depth)
            fade = max(0, 1 - max(0, z - top) / mm(10))
            if fade:
                # Follow the solid wood face until above its top edge, then
                # blend back into the arch so there is no visible jump.
                side = self.footprint.side(x, min(z, top - mm(0.55)), medial)
                if side is not None:
                    direction = 1 if medial else -1
                    move = max(0, (side.y - y) * direction + mm(0.82))
                    y += direction * move * fade * fade * (3 - 2 * fade)
        return Vector((x, y, z))

    def sample(self, uv):
        return self.source.sample(uv)

    derivatives = StrapSurface.derivatives
    frame = StrapSurface.frame

    def fitting_frame(self, uv, angle=0):
        frame = self.frame(uv, angle)
        du, dv = self.derivatives(*uv)
        jacobian = Matrix(((du.dot(frame.x), dv.dot(frame.x)),
                           (du.dot(frame.y), dv.dot(frame.y)))).inverted()

        def seat(x, y, height):
            u, v = Vector(uv) + jacobian @ Vector((x, y))
            u = max(0.005, min(0.995, u))
            fitted = self.frame((u, v))
            return fitted.origin + fitted.normal * height

        frame.seat = seat
        return frame


class Frame:
    def __init__(self, origin, x, normal, angle=0):
        y = normal.cross(x)
        self.origin, self.normal, self.lateral = origin, normal, y
        self.seat = None
        self.x = x * cos(angle) + y * sin(angle)
        self.y = y * cos(angle) - x * sin(angle)

    def map(self, x, y, height, conform=False):
        if conform and self.seat:
            return self.seat(x, y, height)
        offset = self.x * x + self.y * y
        if conform:
            # The fittings bend along the strap arc. An analytic bend keeps
            # their overhanging tips continuous where the leather ends.
            height -= offset.dot(self.lateral) ** 2 / mm(98)
        return self.origin + offset + self.normal * height


def circle(radius, count):
    return [Vector((radius * cos(i * 2 * pi / count), radius * sin(i * 2 * pi / count)))
            for i in range(count)]


def contains(point, polygon):
    x, y = point
    inside = False
    for a, b in zip(polygon, polygon[1:] + polygon[:1]):
        if (a.y > y) != (b.y > y) and x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x:
            inside = not inside
    return inside


def triangulate(outline, holes=(), interior=(), epsilon=1e-6, u_scale=1):
    vertices, edges = [], []
    for loop in (outline, *holes):
        start = len(vertices)
        vertices.extend(loop)
        edges.extend((start + i, start + (i + 1) % len(loop)) for i in range(len(loop)))
    vertices.extend(interior)
    metric = [Vector((p.x * u_scale, p.y)) for p in vertices]
    coords, _, faces, _, _, _ = delaunay_2d_cdt(metric, edges, [], 0, epsilon, False)
    coords = [Vector((p.x / u_scale, p.y)) for p in coords]
    faces = [face for face in faces if contains(sum((coords[i] for i in face), Vector((0, 0))) / 3, outline)]
    for hole in holes:
        faces = [face for face in faces
                 if not contains(sum((coords[i] for i in face), Vector((0, 0))) / 3, hole)]
    return coords, faces


def eyelet_cutout(surface, uv, diameter):
    du, dv = surface.derivatives(*uv)
    frame = surface.frame(uv)
    jacobian = Matrix(((du.dot(frame.x), dv.dot(frame.x)),
                       (du.dot(frame.y), dv.dot(frame.y)))).inverted()
    # The outside lip conceals the cut edge; the open throat is metal-lined.
    loop = [Vector(uv) + jacobian @ p for p in circle(mm(diameter / 2 + 0.35), 24)]
    if any(not contains(p, surface.domain) for p in loop):
        raise ValueError(f"Eyelet {uv} runs outside its strap; move its UV anchor")
    return loop


def mesh_object(scene, name, vertices, faces, material, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(material)
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj[GENERATED] = name
    scene.collection.objects.link(obj)
    return obj


def strap_mesh(scene, name, surface, material, anchors, inner_diameter, thickness):
    holes = [eyelet_cutout(surface, uv, inner_diameter) for uv in anchors]
    outline = []
    for a, b in zip(surface.domain, surface.domain[1:] + surface.domain[:1]):
        steps = max(1, ceil(max(abs(a.x - b.x) * 8, abs(a.y - b.y) * 40)))
        outline.extend(a.lerp(b, i / steps) for i in range(steps))
    interior = [Vector((u / 8, v / 40)) for u in range(1, 8) for v in range(1, 40)]
    interior = [p for p in interior if contains(p, outline) and not any(contains(p, loop) for loop in holes)]
    # The long side-mounted band uses a metric that follows its physical
    # aspect ratio, avoiding skinny triangles beside the grommet rims.
    u_scale = 1
    if any(surface.side_depth):
        du, dv = surface.derivatives(0.5, 0.5)
        u_scale = du.length / dv.length
    points, faces = triangulate(outline, holes, interior, u_scale=u_scale)
    verts = [surface.point(*uv) for uv in points]
    obj = mesh_object(scene, name, verts, faces, material)
    for layer, values in surface.uv_layers.items():
        if layer == STRAP_UV:
            mapping = points
        else:
            mapping = []
            for uv in points:
                _, loops, weights = surface.sample(uv)
                mapping.append(sum((values[i].uv * w for i, w in zip(loops, weights)), Vector((0, 0))))
        target = obj.data.uv_layers.new(name=layer)
        for i, loop in enumerate(obj.data.loops):
            target.data[i].uv = mapping[loop.vertex_index]
    obj.data.uv_layers[STRAP_UV].active_render = True
    obj.data.uv_layers.active = obj.data.uv_layers[STRAP_UV]
    solid = obj.modifiers.new("Leather thickness", "SOLIDIFY")
    solid.thickness, solid.offset = mm(thickness), -1
    solid.use_even_offset = False
    solid.use_quality_normals = True
    bevel = obj.modifiers.new("Leather edge bevel", "BEVEL")
    bevel.width, bevel.segments, bevel.angle_limit = mm(LEATHER_BEVEL), 2, radians(42)
    return obj


def triangles(mesh):
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def freeze(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    updated = bpy.data.meshes.new_from_object(
        obj.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph,
    )
    previous = obj.data
    obj.modifiers.clear()
    obj.data = updated
    if not previous.users:
        bpy.data.meshes.remove(previous)


def outward_normals(obj):
    mesh = obj.data
    edit = bmesh.new()
    edit.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
    edit.to_mesh(mesh)
    edit.free()
    mesh.update()


def flatten_underside(mesh):
    footprint = WoodFootprint(mesh)
    first, last = footprint.x_range
    datum = footprint.z_range[0]
    step = (last - first) / 160
    profile = []
    for i in range(161):
        x = max(first + mm(0.12), min(last - mm(0.12), first + i * step))
        point = footprint.bottom(x, footprint.middle_y)
        profile.append(point.z if point is not None else (profile[-1] if profile else datum))
    for vertex in mesh.vertices:
        p = vertex.co
        t = (p.x - first) / step
        i = min(159, max(0, int(t)))
        current = profile[i] + (profile[i + 1] - profile[i]) * (t - i)
        # Keep the toe rocker and the small rounding right at the back edge.
        toe = max(0, min(1, (p.x - (last - mm(26))) / mm(26)))
        heel = max(0, min(1, (first + mm(5) - p.x) / mm(5)))
        blend = max(heel * heel, toe * toe)
        move = max(0, current - datum) * (1 - blend)
        height = max(0, p.z - current)
        p.z -= move * max(0, 1 - height / mm(28)) ** 1.1
    mesh.update()


def shape_footprint(mesh):
    points = [vertex.co for vertex in mesh.vertices]
    heel, toe = min(p.x for p in points), max(p.x for p in points)
    center_x = (heel + toe) / 2
    center_y = (min(p.y for p in points) + max(p.y for p in points)) / 2
    length = toe - heel
    for p in points:
        station = (p.x - heel) / length
        for (start, left), (end, right) in zip(SOLE_WIDTH_PROFILE, SOLE_WIDTH_PROFILE[1:]):
            if station <= end:
                t = (station - start) / (end - start)
                width = left + (right - left) * t * t * (3 - 2 * t)
                break
        p.x = center_x + (p.x - center_x) * SOLE_LENGTH_SCALE
        p.y = center_y + (p.y - center_y) * width
    mesh.update()


def wood_mesh(scene, source, transform, material):
    name = "Walnut wedge · etched heel"
    obj = bpy.data.objects.new(name, source.data.copy())
    obj[GENERATED] = name
    scene.collection.objects.link(obj)
    obj.data.transform(transform)
    flatten_underside(obj.data)
    shape_footprint(obj.data)
    obj.data.materials.clear()
    obj.data.materials.append(material)
    count = triangles(obj.data)
    if count > WOOD_TRIANGLES:
        decimate = obj.modifiers.new("Wood triangle budget", "DECIMATE")
        decimate.ratio = WOOD_TRIANGLES / count
        freeze(obj)
    if TATTOO_UV not in obj.data.uv_layers:
        raise RuntimeError("Wood optimization lost its tattoo UV map")
    outward_normals(obj)
    return obj


class MeshBatch:
    """Accumulate disconnected, closed geometry in one material draw call."""

    def __init__(self):
        self.vertices, self.faces = [], []

    def ring(self, points):
        start = len(self.vertices)
        self.vertices.extend(points)
        return list(range(start, len(self.vertices)))

    def bridge(self, first, second):
        for i, j in zip(range(len(first)), (*range(1, len(first)), 0)):
            self.faces.append((first[i], first[j], second[j], second[i]))

    def lathe(self, frame, profile, count=24, closed=True):
        rings = [
            self.ring([frame.map(p.x, p.y, height) for p in circle(mm(radius), count)])
            for radius, height in profile
        ]
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        if closed:
            self.bridge(rings[-1], rings[0])
        else:
            self.faces.extend((tuple(reversed(rings[0])), tuple(rings[-1])))

    def profile(self, frame, outline, levels, hollow=False, conform=True):
        contours = [([p * scale for p in outline], height) for scale, height in levels]
        return self.contours(frame, contours, hollow, conform)

    def contours(self, frame, levels, hollow=False, conform=True):
        rings = [self.ring([frame.map(p.x, p.y, mm(z), conform) for p in outline])
                 for outline, z in levels]
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        if hollow:
            self.bridge(rings[-1], rings[0])
        return rings

    def cap(self, ring, outline):
        points, faces = triangulate(outline, epsilon=1e-8)
        indices = [min(range(len(outline)), key=lambda i: (outline[i] - p).length_squared)
                   for p in points]
        self.faces.extend(tuple(ring[indices[i]] for i in face) for face in faces)

    def object(self, scene, name, material, smooth=True):
        obj = mesh_object(scene, name, self.vertices, self.faces, material, smooth)
        outward_normals(obj)
        if smooth:
            obj.data.set_sharp_from_angle(angle=radians(36))
        return obj


def make_eyelets(batch, surface, anchors, outside, inside, leather):
    for anchor in anchors:
        frame = surface.frame(anchor)
        outer, inner = outside / 2, inside / 2
        section = [
            (inner + 0.08, -leather - 0.18), (inner, -leather + 0.14),
            (inner, 0.53), (inner + 0.38, 0.91),
            (outer - 0.50, 0.88), (outer, 0.50), (outer, 0.16),
            (outer - 0.35, -0.10), (inner + 0.61, -0.17),
            (inner + 0.68, -leather - 0.17),
        ]
        batch.lathe(frame, [(r, mm(z)) for r, z in section])


def stud_row(batch, surface):
    lo, hi = STUD_ROW_V
    samples = [(lo + (hi - lo) * i / 160) for i in range(161)]
    pts = [surface.point(STUD_ROW_U, v) for v in samples]
    lengths = [0]
    for a, b in zip(pts, pts[1:]):
        lengths.append(lengths[-1] + (a - b).length)
    step = mm(STUD_SPACING)
    offset = (lengths[-1] % step) / 2
    count, span = 0, 1
    while offset + count * step <= lengths[-1]:
        distance = offset + count * step
        while lengths[span] < distance:
            span += 1
        factor = (distance - lengths[span - 1]) / (lengths[span] - lengths[span - 1])
        v = samples[span - 1] + factor * (samples[span] - samples[span - 1])
        radius = STUD_DIAMETER / 2
        batch.lathe(surface.frame((STUD_ROW_U, v)), [
            (radius * 0.90, -mm(0.10)), (radius, mm(0.19)), (radius * 0.83, mm(0.70)),
            (radius * 0.52, mm(1.02)), (radius * 0.18, mm(1.13)),
        ], 12, False)
        count += 1
    return count


def oval_buckle(batch, strap):
    width, span, depth = OVAL_SIZE
    frame = strap.fitting_frame(OVAL_UV, radians(-3))
    outline = [Vector((p.x * mm(width / 2), p.y * mm(span / 2))) for p in circle(1, 48)]
    batch.profile(frame, outline, [
        (0.94, 0.08), (1, 0.62), (1, depth - 0.75), (0.96, depth),
        (0.86, depth + 0.22), (0.77, depth - 0.10), (0.70, depth - 0.85),
        (0.70, 0.42), (0.75, 0.08),
    ], hollow=True)
    for p in outline:
        center = frame.map(p.x * 0.866, p.y * 0.866, mm(depth + 0.10), True)
        bead = Frame(center, frame.x, frame.normal)
        batch.lathe(bead, [(0.44, 0), (0.47, mm(0.21)), (0.19, mm(0.48))], 6, False)


def toe_buckle_outline():
    # Two tapered arms are joined by a broad, continuously curved nose.
    guides = [
        ((-12.15, -14.5), (-13.0, -8.2), (-13.2, -4.5), (-12.65, -0.1)),
        ((-12.65, -0.1), (-12.03, 5.15), (-7.6, 7.36), (0, 7.45)),
        ((0, 7.45), (7.3, 7.55), (11.5, 4.84), (12.2, -0.12)),
        ((12.2, -0.12), (12.97, -5.5), (12.9, -8.78), (12.4, -14.5)),
        ((11.4, -14.5), (11.4, -8.35), (10.95, -4.52), (10.36, -0.95)),
        ((10.36, -0.95), (9.61, 2.47), (5.76, 3.62), (0, 3.69)),
        ((0, 3.69), (-5.91, 3.72), (-9.66, 1.87), (-10.14, -1.45)),
        ((-10.14, -1.45), (-10.90, -5.26), (-10.82, -8.68), (-11.22, -14.5)),
    ]
    outline = []
    for index, guide in enumerate(guides):
        points = interpolate_bezier(*(Vector((mm(x), mm(y), 0)) for x, y in guide), 9)
        # Keep the short end faces where the outer rails turn into the inner rails.
        outline.extend(p.to_2d() for p in (points if index in (3, 7) else points[:-1]))
    return list(reversed(outline))


def toe_buckle(batch, pin, strap):
    frame = strap.fitting_frame(TOE_BUCKLE_EYELET)
    outline = toe_buckle_outline()
    heel = inset_outline(outline, 0.15)
    face = inset_outline(outline, 0.22)
    rings = batch.contours(frame, [(heel, 0.10), (outline, 0.34), (outline, 1.45), (face, 1.67)])
    batch.cap(rings[0], heel)
    batch.cap(rings[-1], face)
    # The return bar follows the back of the strap between two eyelets.
    bar = [
        batch.ring([frame.map(mm(x), -mm(18.0) + p.x, -mm(2.35) + p.y, True)
                    for p in circle(mm(0.68), 8)])
        for x in (-11.8, -8, -4, 0, 4, 8, 11.8)
    ]
    for a, b in zip(bar, bar[1:]):
        batch.bridge(a, b)
    batch.faces.extend((tuple(reversed(bar[0])), tuple(bar[-1])))
    for x in (-11.8, 11.8):
        a = frame.map(mm(x), -mm(14.1), mm(0.40), True)
        b = frame.map(mm(x), -mm(18.0), -mm(2.35), True)
        axle = Frame(a, frame.x, (b - a).normalized())
        batch.lathe(axle, [(0.39, 0), (0.57, (b - a).length)], 8, False)

    # The short pin is rooted in the arch and its tapered tip enters the eyelet.
    rings = []
    for y, z, size in ((7.05, 1.30, 0.70), (6.37, 1.74, 0.84), (4.82, 1.81, 0.79),
                       (2.53, 1.36, 0.71), (0.84, 0.67, 0.56), (0.10, -0.46, 0.35)):
        rings.append(pin.ring([frame.map(p.x, mm(y), mm(z) + p.y, True)
                               for p in circle(mm(size), 12)]))
    for a, b in zip(rings, rings[1:]):
        pin.bridge(a, b)
    pin.faces.extend((tuple(reversed(rings[0])), tuple(rings[-1])))


def star_outline():
    # The reference has two longer points and deep, sharp valleys.
    tips = (1.11, 0.89, 0.99, 0.94, 1.03)
    valleys = (0.36, 0.35, 0.39, 0.36, 0.37)
    radii = [r for pair in zip(tips, valleys) for r in pair]
    return [p * scale for p, scale in zip(circle(mm(STAR_DIAMETER / 2), 10), radii)]


def cross_outline():
    # Each of the four flared arms has a concave end and two raised corners.
    arm = [
        (0.32, -0.32), (0.42, -0.267), (0.53, -0.249), (0.65, -0.266),
        (0.78, -0.321), (0.91, -0.407), (0.98, -0.430), (0.99, -0.404),
        (0.94, -0.285), (0.895, -0.146), (0.88, 0), (0.895, 0.146),
        (0.94, 0.285), (0.99, 0.404), (0.98, 0.430), (0.91, 0.407),
        (0.78, 0.321), (0.65, 0.266), (0.53, 0.249), (0.42, 0.267),
    ]
    radius = mm(CROSS_DIAMETER / 2)
    return [Vector((x * cos(a) - y * sin(a), x * sin(a) + y * cos(a))) * radius
            for a in (0, pi / 2, pi, 1.5 * pi) for x, y in arm]


def inset_outline(outline, inset):
    result = []
    for a, b, c in zip(outline[-1:] + outline[:-1], outline, outline[1:] + outline[:1]):
        first, second = (b - a).normalized(), (c - b).normalized()
        normal = Vector((-first.y - second.y, first.x + second.x))
        offset = normal * (mm(inset) / max(0.37, 1 + first.dot(second)))
        result.append(b + offset)
    return result


def rhinestone(batch, frame, point, height, radius, angle):
    center = frame.map(point.x, point.y, mm(height), True)
    cell = Frame(center, frame.x, frame.normal, angle)
    rings = [
        batch.ring([cell.map(q.x, q.y, mm(z)) for q in circle(mm(radius * factor), 6)])
        for factor, z in ((0.82, 0), (1, 0.19), (0.48, 0.36))
    ]
    for a, b in zip(rings, rings[1:]):
        batch.bridge(a, b)
    batch.faces.extend((tuple(reversed(rings[0])), tuple(rings[-1])))


def pave(stones, frame, outline, depth, hole):
    pitch = mm(1.28)
    rim = inset_outline(outline, 0.51)
    heart_clearance = inset_outline(hole, -0.5)
    for j in range(-15, 16):
        for i in range(-15, 16):
            p = Vector(((i + 0.5 * (j % 2)) * pitch, j * pitch * sqrt(3) / 2))
            if contains(p, rim) and not contains(p, heart_clearance):
                size = 0.52 + 0.038 * sin(i * 2.17 + j * 3.41)
                rhinestone(stones, frame, p, depth, size, (i * 0.17 + j * 0.41) % pi)


def rim_pave(stones, frame, path, depth):
    edges = [(a, b, (b - a).length) for a, b in zip(path, path[1:] + path[:1])]
    length = sum(edge[2] for edge in edges)
    step = length / round(length / mm(1.15))
    distance = step / 2
    for a, b, span in edges:
        while distance < span:
            p = a.lerp(b, distance / span)
            rhinestone(stones, frame, p, depth, 0.43, p.x / mm(2.5))
            distance += step
        distance -= span


def filigree_ribbon(metal, frame, path):
    rings = []
    for i, p in enumerate(path):
        tangent = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
        offset = Vector((-tangent.y, tangent.x)) * mm(0.42)
        a, b = p - offset, p + offset
        rings.append(metal.ring([frame.map(x.x, x.y, mm(z), True)
                                for x, z in ((a, 0.68), (b, 0.68), (b, 1.25), (a, 1.25))]))
    for first, second in zip(rings, rings[1:]):
        metal.bridge(first, second)
    metal.faces.extend((tuple(reversed(rings[0])), tuple(rings[-1])))


def cross_web(metal, frame):
    radius = mm(CROSS_DIAMETER / 2)
    for rotation in (0, pi / 2, pi, 1.5 * pi):
        for sign in (-1, 1):
            control = [
                Vector((x * cos(rotation) - sign * y * sin(rotation),
                        x * sin(rotation) + sign * y * cos(rotation))) * radius
                for x, y in ((0.942, 0.315), (0.58, 0.26), (0.60, -0.12), (0.13, -0.117))
            ]
            filigree_ribbon(metal, frame, interpolate_bezier(*control, 12))


def heart_outline():
    return [Vector((
        13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 2.2,
        16 * sin(t) ** 3,
    )) * mm(0.23) for t in (2 * pi * i / 32 for i in range(32))]


def charms(metal, stones, enamel, filigree, vamp):
    cross = vamp.frame(CROSS_UV, radians(21))
    star = vamp.frame(STAR_UV, radians(168))
    for frame, lift, tilt in ((cross, 0.9, 0.21), (star, 2.85, 0.16)):
        frame.origin += frame.normal * mm(lift)
        frame.normal = frame.normal.lerp(UP, tilt).normalized()
        frame.x = (frame.x - frame.x.dot(frame.normal) * frame.normal).normalized()
        frame.y = frame.normal.cross(frame.x)

    outline = star_outline()
    rings = metal.profile(star, outline, [
        (0.97, 0.03), (1, 0.28), (1, 1.91), (0.98, 2.17),
        (0.925, 2.17), (0.91, 1.79),
    ])
    metal.cap(rings[0], [p * 0.97 for p in outline])
    metal.cap(rings[-1], [p * 0.91 for p in outline])
    heart = heart_outline()
    rings = enamel.profile(star, heart, [(0.98, 1.76), (1, 1.92), (0.95, 2.11)])
    enamel.cap(rings[0], [p * 0.98 for p in heart])
    enamel.cap(rings[-1], [p * 0.95 for p in heart])
    pave(stones, star, [p * 0.91 for p in outline], 1.79, heart)
    rhinestone(stones, star, Vector((mm(0.14), 0)), 2.12, 0.94, 0.54)

    outline = cross_outline()
    metal.contours(cross, [
        (inset_outline(outline, 0.10), 0.05), (outline, 0.30), (outline, 1.56),
        (inset_outline(outline, 0.14), 1.75), (inset_outline(outline, 1.09), 1.75),
        (inset_outline(outline, 1.38), 1.45), (inset_outline(outline, 1.38), 0.27),
        (inset_outline(outline, 1.22), 0.05),
    ], hollow=True)
    cross_web(filigree, cross)
    rim_pave(stones, cross, inset_outline(outline, 0.62), 1.74)
    for x, y in ((-0.27, 0.23), (0.20, 0.22)):
        centre = star.map(mm(x * STAR_DIAMETER / 2), mm(y * STAR_DIAMETER / 2), 0, True)
        metal.lathe(Frame(centre, star.x, star.normal),
                    [(0.90, -mm(3.1)), (0.94, mm(0.16))], 10, False)


def flat_outsole(scene, wood, material):
    points = [v.co.copy() for v in wood.data.vertices]
    tree = BVHTree.FromPolygons(points, [tuple(p.vertices) for p in wood.data.polygons])
    floor = min(p.z for p in points)
    height_limit = floor + mm(OUTSOLE_CONTACT_RISE)
    min_x, max_x = min(p.x for p in points), max(p.x for p in points)
    span = max_x - min_x
    batch = MeshBatch()

    def contact(xy, start, stop):
        x, y = xy
        if not start < x < stop:
            return None
        p, normal, _, _ = tree.ray_cast(Vector((x, y, floor - mm(10))), UP)
        return p if p is not None and p.z <= height_limit and normal.z < -0.20 else None

    start, stop = min_x, max_x
    samples = [
        hit for j in range(-16, 17) for i in range(1, 40)
        if (hit := contact((start + (stop - start) * i / 40, span * j / 80), start, stop)) is not None
    ]
    if not samples:
        raise ValueError("Cannot find a continuous sole contact patch")
    center = sum((p.to_2d() for p in samples), Vector((0, 0))) / len(samples)
    if contact(center, start, stop) is None:
        center = min(samples, key=lambda p: (p.to_2d() - center).length).to_2d()
    outline = []
    for direction in circle(1, 64):
        a, b = 0, span * 0.6
        for _ in range(18):
            d = (a + b) / 2
            if contact(center + direction * d, start, stop) is None:
                b = d
            else:
                a = d
        outline.append(center + direction * max(a - mm(0.28), a * 0.95))
    inner = [(center.lerp(p, fraction)) for fraction in (0.25, 0.49, 0.72, 0.89) for p in outline]
    coords, faces = triangulate(outline, interior=[center, *inner], epsilon=1e-8)
    samples = [contact(p, start, stop) for p in coords]
    if any(p is None for p in samples):
        raise RuntimeError("An outsole boundary exceeds the contact patch")
    top = batch.ring([p + UP * mm(0.32) for p in samples])
    bottom = batch.ring([Vector((p.x, p.y, floor - mm(OUTSOLE_THICKNESS - 0.32))) for p in samples])
    batch.faces.extend(tuple(top[i] for i in f) for f in faces)
    batch.faces.extend(tuple(bottom[i] for i in reversed(f)) for f in faces)
    edge = [min(range(len(coords)), key=lambda i: (coords[i] - p).length) for p in outline]
    batch.bridge([bottom[i] for i in edge], [top[i] for i in edge])
    obj = batch.object(scene, "Rubber outsole · continuous flat base", material)
    bevel = obj.modifiers.new("Soft rubber edge", "BEVEL")
    bevel.width, bevel.segments, bevel.angle_limit = mm(0.24), 2, radians(48)
    return obj


def source_setup():
    objects = []
    for name in (WOOD_OBJECT, BLACK_OBJECT, BROWN_OBJECT):
        obj = bpy.data.objects.get(name)
        if obj is None or obj.type != "MESH":
            raise ValueError(f"Expected source mesh {name!r}. Set the mesh names at the top of the script.")
        objects.append(obj)
    wood, black, vamp = objects
    window = bpy.context.window
    previous = window.scene
    scenes = [scene for scene in wood.users_scene if not scene.get(GENERATED)
              and all(scene.objects.get(obj.name) == obj for obj in objects)]
    if not scenes:
        raise ValueError("The three source meshes must belong to the same source scene.")
    source_scene = previous if previous in scenes else scenes[0]
    units = SOURCE_UNIT_METRES
    if units is None:
        if source_scene.unit_settings.system == "NONE":
            raise ValueError("Set SOURCE_UNIT_METRES to the number of metres per source Blender unit.")
        units = source_scene.unit_settings.scale_length
    if units <= 0:
        raise ValueError("SOURCE_UNIT_METRES must be positive.")
    tattoo = bpy.data.images.get(TATTOO_IMAGE)
    if tattoo is None or TATTOO_UV not in wood.data.uv_layers:
        raise ValueError(f"A tattoo mask {TATTOO_IMAGE!r} and wood UV {TATTOO_UV!r} are required.")
    if not tattoo.packed_file and not Path(bpy.path.abspath(tattoo.filepath)).is_file():
        raise ValueError(f"The tattoo mask file is missing: {tattoo.filepath}")
    try:
        window.scene = source_scene
        bpy.context.view_layer.update()
        world = [obj.matrix_world.copy() for obj in objects]
    finally:
        window.scene = previous
    origin, rotation, _ = world[0].decompose()
    local = (Matrix.Translation(origin) @ rotation.to_matrix().to_4x4()).inverted()
    scale = Matrix.Scale(units, 4)
    # Discard sub-micron matrix round-off after removing the common shoe pose.
    transforms = [scale @ Matrix([tuple(round(value, 6) for value in row) for row in local @ matrix])
                  for matrix in world]
    return objects, transforms, tattoo


def build_scene(scene, objects, transforms, tattoo):
    wood_source, black_source, vamp_source = objects
    wood_transform, black_transform, vamp_transform = transforms
    log("Sampling source UVs and building the walnut wedge")
    footbed_scan = bpy.data.images.get(WOOD_TOP_IMAGE) if WOOD_TOP_UV in wood_source.data.uv_layers else None
    wood = wood_mesh(scene, wood_source, wood_transform, wood_material(tattoo, footbed_scan))
    footprint = WoodFootprint(wood.data)
    black_source = StrapSurface(black_source, black_transform)
    vamp_source = StrapSurface(vamp_source, vamp_transform)
    black = CrossedStrap(black_source, footprint, BLACK_PATH, side_depth=BLACK_SIDE_DEPTH)
    vamp = CrossedStrap(vamp_source, footprint, CROC_PATH, edge_inset=(0, 3.6))
    trim = CrossedStrap(vamp_source, footprint, LEOPARD_PATH, edge_inset=(3.6, 0), keep_uv=False)
    metal, crystal, rubber = hardware_materials()

    log("Building three sculpted bands, leather edges and real eyelet openings")
    strap_mesh(scene, "Black leather · instep", black, black_material(),
               INSTEP_EYELETS, EYELET_INNER, LEATHER_THICKNESS)
    strap_mesh(scene, "Brown crocodile leather · vamp", vamp, croc_material(),
               (), 0, LEATHER_THICKNESS)
    trim_thickness = 1.7
    strap_mesh(scene, "Leopard calf hair · layered trim", trim, leopard_material(),
               TRIM_EYELETS, TRIM_EYELET_INNER, trim_thickness)

    log("Modeling the oval fitting, toe buckle and interlaced filigree charms")
    hardware, stones, buckles, enamel = MeshBatch(), MeshBatch(), MeshBatch(), MeshBatch()
    dark_metal = Shader("Mat_Oxidized_Silver", Base_Color=srgb("686C6B"),
                        Metallic=1, Roughness=0.34).material
    make_eyelets(hardware, black, INSTEP_EYELETS, EYELET_OUTER, EYELET_INNER, LEATHER_THICKNESS)
    studs = stud_row(hardware, black)
    make_eyelets(hardware, trim, TRIM_EYELETS, TRIM_EYELET_OUTER, TRIM_EYELET_INNER, trim_thickness)
    oval_buckle(buckles, black)

    front_buckle = MeshBatch()
    toe_buckle(front_buckle, hardware, trim)
    front_buckle.object(
        scene, "Pewter · curved toe buckle",
        Shader("Mat_Toe_Buckle_Satin_Pewter", Base_Color=srgb("5B564E"),
               Metallic=0.94, Roughness=0.42).material,
    )
    charms(hardware, stones, enamel, buckles, vamp)
    enamel.object(scene, "Black enamel · star heart",
                  Shader("Mat_Star_Heart", Base_Color=srgb("151313"), Roughness=0.33).material)
    buckles.object(scene, "Oxidized silver · buckles and filigree", dark_metal)
    hardware.object(scene, "Aged silver · eyelets, studs and interlaced charms", metal)
    stones.object(scene, "Pavé · faceted rhinestones", crystal, smooth=False)
    log(f"Placed {len(INSTEP_EYELETS)} instep eyelets, {studs} upper-edge studs, "
        f"{len(TRIM_EYELETS)} trim eyelets and {len(stones.vertices) // 18} stones")

    log("Fitting a continuous flat rubber outsole")
    flat_outsole(scene, wood, rubber)
    for texture in (tattoo, footbed_scan):
        if texture and not texture.packed_file:
            texture.pack()


def measure(scene):
    result = {}
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in scene.objects:
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh(preserve_all_data_layers=True, depsgraph=depsgraph)
        try:
            result[obj.name] = triangles(mesh)
            if set(obj.data.uv_layers.keys()) - set(mesh.uv_layers.keys()):
                raise RuntimeError(f"{obj.name} lost a source UV layer")
            if any(abs(value) > 1e-6 for value in obj.location) or any(
                abs(value - 1) > 1e-6 for value in obj.scale
            ) or any(abs(value) > 1e-6 for value in obj.rotation_euler):
                raise RuntimeError(f"{obj.name} has unapplied transforms")
        finally:
            evaluated.to_mesh_clear()
    count = sum(result.values())
    for name, amount in result.items():
        log(f"  {amount:>5,} triangles | {name}")
    if count >= TRIANGLE_LIMIT:
        raise RuntimeError(f"Mesh uses {count:,} triangles. Budget is below {TRIANGLE_LIMIT:,}.")
    log(f"{count:,} triangles before Draco")
    return count


def new_scene(window, name):
    scene = bpy.data.scenes.new(name)
    scene[GENERATED] = True
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8
    scene.render.bake.target = "IMAGE_TEXTURES"
    window.scene = scene
    return scene


def inspect_glb(path, expected_triangles):
    with path.open("rb") as file:
        magic, version, size = struct.unpack("<4sII", file.read(12))
        json_size, kind = struct.unpack("<I4s", file.read(8))
        if (magic, version, kind) != (b"glTF", 2, b"JSON") or size != path.stat().st_size:
            raise RuntimeError("The exporter did not create a valid GLB 2.0 container")
        doc = json.loads(file.read(json_size))
    draco = "KHR_draco_mesh_compression"
    primitives = [p for mesh in doc.get("meshes", []) for p in mesh["primitives"]]
    if (draco not in doc.get("extensionsRequired", []) or not primitives
            or any(draco not in p.get("extensions", {}) for p in primitives)):
        raise RuntimeError("The GLB is missing Draco data. Check Blender's bundled Draco encoder.")
    attrs = [p["attributes"] for p in primitives]
    if any(not {"POSITION", "NORMAL", "TEXCOORD_0"} <= set(a) for a in attrs):
        raise RuntimeError("An exported primitive is missing normals or texture coordinates")
    count = sum(doc["accessors"][p["indices"]]["count"] // 3 for p in primitives)
    if count != expected_triangles or count >= TRIANGLE_LIMIT:
        raise RuntimeError(f"Unexpected GLB triangle count {count:,}; expected {expected_triangles:,}.")
    images = doc.get("images", [])
    if not images or any("bufferView" not in image for image in images):
        raise RuntimeError("Expected all GLB images to be embedded")
    if any("uri" in buffer for buffer in doc.get("buffers", [])):
        raise RuntimeError("GLB refers to an external buffer")
    log(f"Verified {count:,} triangles, {len(primitives)} Draco primitives and {len(images)} embedded images")


@contextmanager
def export_names(scene):
    """Make exported node/material names stable while the editable IDs exist."""
    saved = []
    def reserve(item, collection, name):
        current = collection.get(name)
        if current == item:
            return
        if current is not None:
            saved.append((current, current.name))
            current.name = name + " · retained"
        saved.append((item, item.name))
        item.name = name

    try:
        for obj in scene.objects:
            reserve(obj, bpy.data.objects, obj[GENERATED])
            reserve(obj.data, bpy.data.meshes, obj[GENERATED])
            for mat in obj.data.materials:
                reserve(mat, bpy.data.materials, mat[GENERATED])
        yield
    finally:
        for item, name in reversed(saved):
            item.name = name


def bake_and_export(window, model, output, expected_triangles):
    scene = new_scene(window, "Re:Play · Temporary bake")
    # Reuse the showcase baking and selection helpers from this directory.
    baker = run_path(str(BAKER_PATH))
    try:
        for source in model.objects:
            obj = source.copy()
            obj.data = source.data.copy()
            scene.collection.objects.link(obj)
            freeze(obj)
            outward_normals(obj)
            size = TEXTURE_SIZE.get(obj.data.materials[0][GENERATED], DEFAULT_TEXTURE_SIZE)
            log(f"Baking PBR maps at {size}px | {source.name}")
            baker["bake_object"](obj, resolution=size)
            expected_uv = set(source.data.uv_layers.keys())
            if not expected_uv and not obj.data.uv_layers:
                # Constant metal still exports a valid UV set for renderer parity.
                obj.data.uv_layers.new(name=baker["BAKE_UV"])
                expected_uv.add(baker["BAKE_UV"])
            if not expected_uv <= set(obj.data.uv_layers.keys()):
                raise RuntimeError(f"{source.name} is missing a source or baked UV layer")
        baker["select"](list(scene.objects))
        with export_names(scene):
            bpy.ops.export_scene.gltf(
                filepath=str(output), export_format="GLB", use_selection=True,
                export_image_format="AUTO", export_unused_images=False,
                export_apply=False, export_animations=False, export_cameras=False, export_lights=False,
                export_normals=True, export_texcoords=True,
                export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                export_draco_position_quantization=15, export_draco_normal_quantization=11,
                export_draco_texcoord_quantization=14,
            )
        inspect_glb(output, expected_triangles)
    finally:
        window.scene = model
        discard_scene(scene)


def discard_scene(scene):
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.scenes.remove(scene)


def remove_orphans(before):
    for group in ("meshes", "materials", "images"):
        collection = getattr(bpy.data, group)
        for item in list(collection):
            if not item.users and item.as_pointer() not in before[group]:
                collection.remove(item)


def save_editable(destination):
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.clip_start = 0.001
                space.region_3d.view_perspective = "PERSP"
                space.region_3d.view_location = (0, 0, 0.045)
                space.region_3d.view_distance = 0.40
                space.region_3d.view_rotation = Vector((0.25, -0.88, 0.35)).to_track_quat("Z", "Y")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination), copy=True, relative_remap=False)
    log(f"Saved editable procedural scene to {destination}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT, help="Destination .glb")
    parser.add_argument("--blend", type=Path, help="Optional editable .blend destination")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    output = args.output.expanduser().resolve()
    blend = args.blend.expanduser().resolve() if args.blend else None
    if output.suffix.lower() != ".glb" or (blend and blend.suffix.lower() != ".blend"):
        parser.error("Use a .glb output path and an optional .blend path.")
    if blend and blend == Path(bpy.data.filepath).resolve():
        parser.error("Choose a separate --blend destination to keep the original input file.")
    originals, transforms, tattoo = source_setup()

    window = bpy.context.window
    previous = window.scene
    previous_assets = [scene for scene in bpy.data.scenes if scene.get(GENERATED)]
    stale_ids = {
        group: {item.as_pointer() for item in getattr(bpy.data, group)}
        for group in ("meshes", "materials", "images")
    }
    for old in previous_assets:
        for obj in old.objects:
            if obj.type == "MESH":
                stale_ids["meshes"].discard(obj.data.as_pointer())
                for mat in obj.data.materials:
                    if mat and mat.get(GENERATED):
                        stale_ids["materials"].discard(mat.as_pointer())
    stage = new_scene(window, ASSET_SCENE)
    committed = False
    try:
        build_scene(stage, originals, transforms, tattoo)
        expected_triangles = measure(stage)
        output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix=".re-play-", dir=output.parent) as tmp:
            candidate = Path(tmp) / output.name
            bake_and_export(window, stage, candidate, expected_triangles)
            candidate.replace(output)
        for old in previous_assets:
            discard_scene(old)
        committed = True
        stage.name = ASSET_SCENE
        remove_orphans(stale_ids)
        for obj in stage.objects:
            obj.name = obj[GENERATED]
            for material in obj.data.materials:
                material.name = material[GENERATED]
        if blend:
            blend.parent.mkdir(parents=True, exist_ok=True)
            save_editable(blend)
        log(f"Exported {output} ({output.stat().st_size / 1024**2:.2f} MiB)")
    finally:
        if not committed:
            window.scene = previous
            discard_scene(stage)
            remove_orphans(stale_ids)


if __name__ == "__main__":
    main()
