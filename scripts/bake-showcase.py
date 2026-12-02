"""Bake one product blend and export a self-contained showcase GLB.

blender -b input.blend -t 4 -P scripts/bake-showcase.py -- output.glb [preview-dir] [--save-blend path]
"""
from bisect import bisect_right
from collections import Counter, defaultdict
from itertools import accumulate
import argparse
import json
import math
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform, delaunay_2d_cdt


BAKE_UV = "Showcase bake"


def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def surface_for(material):
    output = next(node for node in material.node_tree.nodes
                  if node.type == "OUTPUT_MATERIAL" and node.is_active_output)
    return output.inputs["Surface"]


def shader_layers(surface):
    shader = surface.links[0].from_node
    if shader.type == "BSDF_PRINCIPLED":
        return [shader]
    if shader.type == "MIX_SHADER":
        layers = [socket.links[0].from_node for socket in shader.inputs[1:]]
        if all(layer.type == "BSDF_PRINCIPLED" for layer in layers):
            return layers
    raise ValueError(f"Unsupported shader for baking: {shader.name}")


def copy_input(tree, source, target):
    if source.is_linked:
        tree.links.new(source.links[0].from_socket, target)
    elif source.type == "VALUE" and target.type == "RGBA":
        value = source.default_value
        target.default_value = (value, value, value, 1)
    else:
        target.default_value = source.default_value


def bake_channel(tree, surface, name, target, temporary_nodes):
    layers = shader_layers(surface)
    if len(layers) == 1:
        copy_input(tree, layers[0].inputs[name], target)
        return

    # Bake the mix mask for Uyển Mộc's inlay together with both PBR layers.
    blend = tree.nodes.new("ShaderNodeMixRGB")
    temporary_nodes.append((tree, blend))
    copy_input(tree, surface.links[0].from_node.inputs[0], blend.inputs[0])
    for index, layer in enumerate(layers, 1):
        copy_input(tree, layer.inputs[name], blend.inputs[index])
    tree.links.new(blend.outputs[0], target)


def bake_pass(obj, materials, name, size, bake_type):
    image = bpy.data.images.new(f"{obj.name} {name}", size, size, alpha=False)
    if name != "Base Color":
        image.colorspace_settings.name = "Non-Color"

    temporary_nodes = []
    surfaces = []
    for material, surface in materials:
        tree = material.node_tree
        target = tree.nodes.new("ShaderNodeTexImage")
        target.image = image
        tree.nodes.active = target
        temporary_nodes.append((tree, target))

        if bake_type == "NORMAL":
            continue
        emission = tree.nodes.new("ShaderNodeEmission")
        temporary_nodes.append((tree, emission))
        if name == "Base Color":
            bake_channel(tree, surface, name, emission.inputs["Color"], temporary_nodes)
        else:
            packed = tree.nodes.new("ShaderNodeCombineColor")
            temporary_nodes.append((tree, packed))
            packed.inputs[0].default_value = 1
            bake_channel(tree, surface, "Roughness", packed.inputs[1], temporary_nodes)
            bake_channel(tree, surface, "Metallic", packed.inputs[2], temporary_nodes)
            tree.links.new(packed.outputs[0], emission.inputs["Color"])
        surfaces.append((tree, surface.links[0].from_socket, surface))
        tree.links.new(emission.outputs[0], surface)

    bpy.ops.object.bake(type=bake_type, uv_layer=BAKE_UV, margin=8)
    for tree, source, surface in surfaces:
        tree.links.new(source, surface)
    for tree, node in reversed(temporary_nodes):
        tree.nodes.remove(node)
    image.pack()
    return image


def bake_object(obj, *, resolution=None):
    layers = [shader_layers(surface_for(material)) for material in obj.data.materials if material]
    blended = any(len(group) > 1 for group in layers)
    shaders = [shader for group in layers for shader in group]
    needs_base = blended or any(shader.inputs["Base Color"].is_linked for shader in shaders)
    needs_surface = blended or any(shader.inputs[name].is_linked for shader in shaders
                                   for name in ("Roughness", "Metallic"))
    needs_normal = any(shader.inputs["Normal"].is_linked for shader in shaders)
    if not (needs_base or needs_surface or needs_normal):
        return

    print(f"Baking {obj.name}", flush=True)
    select([obj])
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(
        obj.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph,
    )
    obj.modifiers.clear()
    obj.data = mesh
    for index, material in enumerate(obj.data.materials):
        if material:
            obj.data.materials[index] = material.copy()
        else:
            default_material = bpy.data.materials.new("Unassigned material")
            default_material.use_nodes = True
            obj.data.materials[index] = default_material
    materials = [(material, surface_for(material)) for material in obj.data.materials]

    existing_uv = next((uv.name for uv in obj.data.uv_layers if uv.active_render), None)
    bake_uv = obj.data.uv_layers.new(name=BAKE_UV, do_init=False)
    obj.data.uv_layers.active = bake_uv
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(65), island_margin=.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    # Keep the original render UV for source nodes that use the implicit UV.
    if existing_uv:
        obj.data.uv_layers[existing_uv].active_render = True

    length = max(obj.dimensions)
    size = 1536 if length >= 12 else 768 if length >= 3 else 512
    if obj.name.startswith(("02 · Quai gấm trắng", "02 · Quai gấm chuyển màu")):
        size = 1536
    size = resolution if resolution is not None else size
    maps = {}
    for needed, name, kind in (
        (needs_base, "Base Color", "EMIT"),
        (needs_surface, "Metallic Roughness", "EMIT"),
        (needs_normal, "Normal", "NORMAL"),
    ):
        if needed:
            maps[name] = bake_pass(obj, materials, name, size, kind)

    for material, surface in materials:
        tree = material.node_tree
        layers = shader_layers(surface)
        shader = layers[0]
        if len(layers) > 1:
            tree.links.new(shader.outputs[0], surface)
        uv = tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = BAKE_UV
        for name, image in maps.items():
            inputs = ("Roughness", "Metallic") if name == "Metallic Roughness" else (name,)
            if len(layers) == 1 and not any(shader.inputs[key].is_linked for key in inputs):
                continue
            texture = tree.nodes.new("ShaderNodeTexImage")
            texture.image = image
            tree.links.new(uv.outputs[0], texture.inputs["Vector"])
            output = texture.outputs["Color"]
            if name == "Metallic Roughness":
                separate = tree.nodes.new("ShaderNodeSeparateColor")
                tree.links.new(output, separate.inputs[0])
                tree.links.new(separate.outputs[1], shader.inputs["Roughness"])
                tree.links.new(separate.outputs[2], shader.inputs["Metallic"])
                continue
            if name == "Normal":
                normal = tree.nodes.new("ShaderNodeNormalMap")
                normal.uv_map = BAKE_UV
                tree.links.new(output, normal.inputs["Color"])
                output = normal.outputs["Normal"]
            tree.links.new(output, shader.inputs[name])

    # The current web renderer reads up to four UV sets. Preserve the original
    # render UV for secondary material maps, and drop obsolete source layers.
    if len(obj.data.uv_layers) > 4:
        for layer in list(obj.data.uv_layers):
            if layer.name not in (BAKE_UV, existing_uv):
                obj.data.uv_layers.remove(layer)


def finish_surface(material):
    name = material.name
    if name.startswith("Gỗ"):
        kind, contrast, relief, roughness = "wood", .18, .008, .7
    elif name.startswith(("Quai hồng phấn", "Quai kem ·")):
        kind, contrast, relief, roughness = "suede", .32, .016, .89
    elif name.startswith("Uyển Mộc · gấm"):
        kind, contrast, relief, roughness = "brocade", .07, .003, .55
    elif name.startswith("Gấm trắng"):
        kind, contrast, relief, roughness = "brocade", .13, .009, .76
    elif name.startswith(("Da đen", "Da nâu", "Da lông")):
        kind, contrast, relief, roughness = "leather", .22, .012, .72
    else:
        return

    tree = material.node_tree
    if name.startswith("Gấm trắng · hoa chìm"):
        # The top of the scanned fabric contains stretched pixels. Use the
        # intact part of the scan for both color and relief before baking.
        scans = [node for node in tree.nodes if node.type == "TEX_IMAGE" and node.image
                 and node.image.name in {"uy-linh-moc-band", "uy-linh-moc-band-relief"}]
        if scans:
            uv = scans[0].inputs["Vector"].links[0].from_socket
            crop = tree.nodes.new("ShaderNodeVectorMath")
            crop.operation = "MULTIPLY_ADD"
            crop.inputs[1].default_value = (1, .72, 1)
            crop.inputs[2].default_value = (0, .045, 0)
            tree.links.new(uv, crop.inputs[0])
            for scan in scans:
                tree.links.new(crop.outputs[0], scan.inputs["Vector"])

    # Apply to the wood layer only on the Uyển Mộc sole, preserving its inlay.
    shader = shader_layers(surface_for(material))[0]
    coords = tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    if kind == "brocade":
        # Interlaced warp and weft rather than a uniform gloss across the strap.
        axes = []
        for axis, scale in (("X", 1.7), ("Y", 1.45)):
            band = tree.nodes.new("ShaderNodeTexWave")
            band.bands_direction = axis
            band.inputs["Scale"].default_value = scale
            band.inputs["Distortion"].default_value = .55
            tree.links.new(coords, band.inputs["Vector"])
            axes.append(band.outputs["Fac"])
        thread = tree.nodes.new("ShaderNodeMath")
        thread.operation = "MULTIPLY"
        for value, socket in zip(axes, thread.inputs):
            tree.links.new(value, socket)
        detail = thread.outputs[0]
    else:
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 8 if kind != "wood" else 1
        noise.inputs["Detail"].default_value = 2
        grain = tree.nodes.new("ShaderNodeVectorMath")
        grain.operation = "MULTIPLY"
        grain.inputs[1].default_value = (.55, 9, 12) if kind == "wood" else (
            (1.65, .65, 1) if kind == "suede" else (1, 1, 1)
        )
        tree.links.new(coords, grain.inputs[0])
        tree.links.new(grain.outputs["Vector"], noise.inputs["Vector"])
        detail = noise.outputs["Fac"]

    value = tree.nodes.new("ShaderNodeMath")
    value.operation = "MULTIPLY_ADD"
    value.inputs[1].default_value = contrast
    value.inputs[2].default_value = 1 - contrast * .55
    tree.links.new(detail, value.inputs[0])
    tint = tree.nodes.new("ShaderNodeMixRGB")
    tint.blend_type = "MULTIPLY"
    tint.inputs[0].default_value = 1
    copy_input(tree, shader.inputs["Base Color"], tint.inputs[1])
    tree.links.new(value.outputs[0], tint.inputs[2])
    tree.links.new(tint.outputs[0], shader.inputs["Base Color"])

    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .48
    bump.inputs["Distance"].default_value = relief
    copy_input(tree, shader.inputs["Normal"], bump.inputs["Normal"])
    tree.links.new(detail, bump.inputs["Height"])
    tree.links.new(bump.outputs[0], shader.inputs["Normal"])

    if not shader.inputs["Roughness"].is_linked:
        shader.inputs["Roughness"].default_value = max(roughness, shader.inputs["Roughness"].default_value)
    shader.inputs["Specular IOR Level"].default_value *= .6
    shader.inputs["Coat Weight"].default_value *= .35
    shader.inputs["Sheen Tint"].default_value = (.29, .27, .25, 1)
    shader.inputs["Sheen Roughness"].default_value = .85


def uyen_moc_palette(tree, coordinate):
    palette = tree.nodes.new("ShaderNodeValToRGB")
    palette.label = "Xanh phấn chuyển hồng cánh hoa"
    palette.color_ramp.interpolation = "EASE"
    palette.color_ramp.elements[0].position = .07
    palette.color_ramp.elements[0].color = (.43, .65, .70, 1)
    palette.color_ramp.elements[1].position = .93
    palette.color_ramp.elements[1].color = (.87, .40, .46, 1)
    palette.color_ramp.elements.new(.50).color = (.66, .59, .67, 1)
    tree.links.new(coordinate, palette.inputs["Fac"])

    return palette.outputs["Color"]


def finish_uyen_moc_colors(sole, band, folded_edge, stitches, heel_pad):
    material = band.data.materials[0]
    tree = material.node_tree
    shader = shader_layers(surface_for(material))[0]
    metallic_scan = next(node for node in tree.nodes if node.type == "TEX_IMAGE"
                         and node.image and node.image.name == "uyen-gam-chi-kim")

    # Use the textile's UV direction so the rear stays blue on both sides.
    uv_axes = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(metallic_scan.inputs["Vector"].links[0].from_socket, uv_axes.inputs[0])
    palette = uyen_moc_palette(tree, uv_axes.outputs["X"])

    # Restore fine petal contours from the scan without inheriting its hue.
    photo = next(node for node in tree.nodes if node.type == "TEX_IMAGE"
                 and node.image and node.image.name == "uyen-gam-mau-goc")
    luma = tree.nodes.new("ShaderNodeRGBToBW")
    tree.links.new(photo.outputs["Color"], luma.inputs[0])
    weave_tone = tree.nodes.new("ShaderNodeMapRange")
    weave_tone.inputs["From Min"].default_value = .11
    weave_tone.inputs["From Max"].default_value = .77
    weave_tone.inputs["To Min"].default_value = .62
    weave_tone.inputs["To Max"].default_value = 1.13
    tree.links.new(luma.outputs[0], weave_tone.inputs["Value"])
    cloth = tree.nodes.new("ShaderNodeMixRGB")
    cloth.blend_type = "MULTIPLY"
    cloth.inputs[0].default_value = 1
    tree.links.new(palette, cloth.inputs[1])
    tree.links.new(weave_tone.outputs["Result"], cloth.inputs[2])

    mask = tree.nodes.new("ShaderNodeMapRange")
    mask.interpolation_type = "SMOOTHSTEP"
    mask.inputs["From Min"].default_value = .16
    mask.inputs["From Max"].default_value = .64
    tree.links.new(metallic_scan.outputs["Color"], mask.inputs["Value"])
    coverage = mask.outputs["Result"]
    thread_color = tree.nodes.new("ShaderNodeValToRGB")
    thread_color.color_ramp.elements[0].position = .12
    thread_color.color_ramp.elements[0].color = (.36, .215, .173, 1)
    thread_color.color_ramp.elements[1].position = .91
    thread_color.color_ramp.elements[1].color = (.97, .87, .79, 1)
    tree.links.new(luma.outputs[0], thread_color.inputs["Fac"])
    textile = tree.nodes.new("ShaderNodeMixRGB")
    tree.links.new(coverage, textile.inputs[0])
    tree.links.new(cloth.outputs["Color"], textile.inputs[1])
    tree.links.new(thread_color.outputs["Color"], textile.inputs[2])
    tree.links.new(textile.outputs["Color"], shader.inputs["Base Color"])

    for name, fabric, thread in (("Metallic", 0, .42), ("Roughness", .53, .31)):
        value = tree.nodes.new("ShaderNodeMath")
        value.operation = "MULTIPLY_ADD"
        tree.links.new(coverage, value.inputs[0])
        value.inputs[1].default_value = thread - fabric
        value.inputs[2].default_value = fabric
        tree.links.new(value.outputs[0], shader.inputs[name])
    shader.inputs["Sheen Weight"].default_value = .16

    wood = sole.data.materials[0]
    tree = wood.node_tree
    surface = surface_for(wood)
    wood_shader, _ = shader_layers(surface)
    layer_mix = tree.nodes["Mix (Legacy).002"]
    wood_tint = tree.nodes.new("ShaderNodeMixRGB")
    wood_tint.label = "Gỗ be đào sáng"
    wood_tint.inputs[0].default_value = .41
    wood_tint.inputs[2].default_value = (.93, .65, .48, 1)
    copy_input(tree, layer_mix.inputs[1], wood_tint.inputs[1])
    tree.links.new(wood_tint.outputs["Color"], tree.nodes["Mix (Legacy).004"].inputs[1])
    tree.links.new(wood_shader.outputs[0], surface)

    lining = band.data.materials[1]
    shader_layers(surface_for(lining))[0].inputs["Base Color"].default_value = (.47, .242, .262, 1)
    for edge, blue, pink in (
        (folded_edge, (.41, .62, .66, 1), (.77, .43, .46, 1)),
        (stitches, (.52, .68, .71, 1), (.83, .52, .54, 1)),
    ):
        if not edge:
            continue
        if edge == stitches:
            edge.data.bevel_resolution = 1
        front = edge.data.materials[0]
        shader_layers(surface_for(front))[0].inputs["Base Color"].default_value = pink
        rear = front.copy()
        rear.name = f"{front.name} · xanh phấn"
        shader_layers(surface_for(rear))[0].inputs["Base Color"].default_value = blue
        edge.data.materials.append(rear)
        for spline in edge.data.splines:
            if (edge.matrix_world @ spline.points[0].co.to_3d()).x < 4.5:
                spline.material_index = 1

    if heel_pad:
        ramp = next(node.color_ramp for node in heel_pad.data.materials[0].node_tree.nodes
                    if node.type == "VALTORGB")
        for element, color in zip(ramp.elements, ((.30, .17, .08, 1), (.44, .255, .128, 1), (.53, .34, .18, 1))):
            element.color = color


def refine_uyen_moc_heel(sole, heel_pad):
    def smoothstep(start, end, value):
        t = min(1, max(0, (value - start) / (end - start)))
        return t * t * (3 - 2 * t)

    for obj, bevel_width in ((sole, .094), (heel_pad, .069)):
        if not obj:
            continue
        world = obj.matrix_world.copy()
        local = world.inverted()
        for vertex in obj.data.vertices:
            x, y, z = world @ vertex.co
            heel = 1 - smoothstep(-7.0, -4.6, x)
            taper = heel * (1 - smoothstep(.48, 7.5, z))
            inner_edge = smoothstep(-12.3, -6.15, x)
            # Preserve the footbed and floor height while opening the arch and
            # slimming the block progressively towards its contact surface.
            x += taper * (.29 - 1.10 * inner_edge)
            y = -.16 + (y + .16) * (1 - .12 * taper)
            vertex.co = local @ Vector((x, y, z))
        obj.data.update()
        bevel = next(modifier for modifier in obj.modifiers if modifier.type == "BEVEL")
        bevel.width = bevel_width


def make_uyen_moc_heel_applique(sole):
    # The outlines follow the packed bamboo scan, with minor scan specks removed.
    outline_path = Path(__file__).with_name("uyen-moc-bamboo-outline.json")
    outlines = json.loads(outline_path.read_text())
    coords, faces = [], []
    for outline in outlines:
        start = len(coords)
        coords.extend(Vector(point) for point in outline["uv"])
        faces.append(list(range(start, len(coords))))
    coords.extend(Vector((u / 8, v / 10)) for u in range(1, 8) for v in range(1, 10))
    uv, _, triangles, _, _, regions = delaunay_2d_cdt(coords, [], faces, 1, .00001, True)
    triangles = [triangle for triangle, region in zip(triangles, regions)
                 if len(region) == 1 and not outlines[region[0]]["hole"]]
    used = sorted({index for triangle in triangles for index in triangle})

    bpy.context.view_layer.update()
    surface = BVHTree.FromObject(sole, bpy.context.evaluated_depsgraph_get())
    coords, faces, texture_uv = [], [], []
    for side in (-1, 1):
        indices, normals = {}, {}
        for index in used:
            u, v = uv[index]
            origin = Vector((-11.68 + 3.42 * u, side * 10, .68 + 4.90 * v))
            hit, normal, _, _ = surface.ray_cast(origin, Vector((0, -side, 0)), 10)
            if hit is None:
                raise ValueError(f"Miếng tre Uyển Mộc vượt biên gót tại {u:.3f}, {v:.3f}")
            indices[index] = len(coords)
            normals[index] = normal
            coords.append(hit + normal * .086)
            texture_uv.append((u, v))
        for triangle in triangles:
            a, b, c = (indices[index] for index in triangle)
            if (coords[b] - coords[a]).cross(coords[c] - coords[a]).dot(normals[triangle[0]]) < 0:
                b, c = c, b
            faces.append((a, b, c))

    name = "05 · Họa tiết tre gấm đính nổi"
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(coords, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name="Mặt đính tre")
    for loop in mesh.loops:
        uv_layer.uv[loop.index].vector = texture_uv[loop.vertex_index]
    for polygon in mesh.polygons:
        polygon.use_smooth = True

    textile = bpy.data.materials.new("Uyển Mộc · gấm đính gót")
    textile.use_nodes = True
    tree = textile.node_tree
    shader = shader_layers(surface_for(textile))[0]
    shader.inputs["Roughness"].default_value = .53
    shader.inputs["Sheen Weight"].default_value = .16
    uv_map = tree.nodes.new("ShaderNodeUVMap")
    uv_map.uv_map = uv_layer.name
    axis = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(uv_map.outputs[0], axis.inputs[0])
    direction = tree.nodes.new("ShaderNodeMath")
    direction.operation = "SUBTRACT"
    direction.inputs[0].default_value = 1
    tree.links.new(axis.outputs["Y"], direction.inputs[1])
    palette = uyen_moc_palette(tree, direction.outputs[0])

    relief = tree.nodes.new("ShaderNodeTexImage")
    relief.image = bpy.data.images["uyen-kham-tre-noi"]
    tree.links.new(uv_map.outputs[0], relief.inputs["Vector"])
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .32
    bump.inputs["Distance"].default_value = .012
    tree.links.new(relief.outputs["Color"], bump.inputs["Height"])
    tree.links.new(bump.outputs[0], shader.inputs["Normal"])

    # Soft champagne threads catch light in the veins and on the stitched border.
    glint = tree.nodes.new("ShaderNodeMapRange")
    glint.interpolation_type = "SMOOTHSTEP"
    glint.inputs["From Min"].default_value = .45
    glint.inputs["From Max"].default_value = .66
    glint.inputs["To Max"].default_value = .57
    tree.links.new(relief.outputs["Color"], glint.inputs["Value"])
    face_color = tree.nodes.new("ShaderNodeMixRGB")
    face_color.inputs[2].default_value = (.97, .87, .79, 1)
    tree.links.new(palette, face_color.inputs[1])
    tree.links.new(glint.outputs["Result"], face_color.inputs[0])
    tree.links.new(face_color.outputs["Color"], shader.inputs["Base Color"])

    trim = bpy.data.materials.new("Uyển Mộc · chỉ champagne viền tre")
    trim.use_nodes = True
    shader = shader_layers(surface_for(trim))[0]
    shader.inputs["Base Color"].default_value = (.82, .65, .55, 1)
    shader.inputs["Metallic"].default_value = .42
    shader.inputs["Roughness"].default_value = .31
    mesh.materials.append(textile)
    mesh.materials.append(trim)

    applique = bpy.data.objects.new(name, mesh)
    sole.users_collection[0].objects.link(applique)
    applique.matrix_world = sole.matrix_world
    thickness = applique.modifiers.new("Độ nổi của miếng đính", "SOLIDIFY")
    thickness.thickness = .11
    thickness.offset = -1
    thickness.use_rim_only = True
    thickness.material_offset_rim = 1
    return applique


def finish_sabi_denim(band, fringe):
    material = band.data.materials[0]
    tree = material.node_tree
    shader = shader_layers(surface_for(material))[0]
    uv = tree.nodes.new("ShaderNodeUVMap")
    uv.uv_map = band.data.uv_layers.active.name

    weave = tree.nodes.new("ShaderNodeTexWave")
    weave.wave_type = "BANDS"
    weave.bands_direction = "DIAGONAL"
    weave.inputs["Scale"].default_value = 14
    weave.inputs["Distortion"].default_value = 1.6
    tree.links.new(uv.outputs[0], weave.inputs["Vector"])

    # Lift the gold in the scanned seams while retaining the weave and its shadows.
    scan = shader.inputs["Base Color"].links[0].from_socket
    channels = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(scan, channels.inputs[0])
    warmth = tree.nodes.new("ShaderNodeMath")
    warmth.operation = "SUBTRACT"
    tree.links.new(channels.outputs["Red"], warmth.inputs[0])
    tree.links.new(channels.outputs["Blue"], warmth.inputs[1])
    stripe = tree.nodes.new("ShaderNodeMapRange")
    stripe.interpolation_type = "SMOOTHSTEP"
    stripe.inputs["From Min"].default_value = .012
    stripe.inputs["From Max"].default_value = .069
    tree.links.new(warmth.outputs[0], stripe.inputs["Value"])

    luminance = tree.nodes.new("ShaderNodeRGBToBW")
    tree.links.new(scan, luminance.inputs[0])
    tint = tree.nodes.new("ShaderNodeValToRGB")
    tint.color_ramp.elements[0].position = .05
    tint.color_ramp.elements[0].color = (.32, .184, .051, 1)
    tint.color_ramp.elements[1].position = .62
    tint.color_ramp.elements[1].color = (.93, .68, .28, 1)
    tree.links.new(luminance.outputs[0], tint.inputs["Fac"])
    denim_color = tree.nodes.new("ShaderNodeMixRGB")
    tree.links.new(stripe.outputs["Result"], denim_color.inputs[0])
    tree.links.new(scan, denim_color.inputs[1])
    tree.links.new(tint.outputs["Color"], denim_color.inputs[2])

    thread_value = tree.nodes.new("ShaderNodeMath")
    thread_value.operation = "MULTIPLY_ADD"
    thread_value.inputs[1].default_value = .18
    thread_value.inputs[2].default_value = .87
    tree.links.new(weave.outputs["Fac"], thread_value.inputs[0])
    cloth = tree.nodes.new("ShaderNodeMixRGB")
    cloth.blend_type = "MULTIPLY"
    cloth.inputs[0].default_value = 1
    tree.links.new(denim_color.outputs[0], cloth.inputs[1])
    tree.links.new(thread_value.outputs[0], cloth.inputs[2])
    tree.links.new(cloth.outputs[0], shader.inputs["Base Color"])

    fibers = tree.nodes.new("ShaderNodeBump")
    fibers.inputs["Strength"].default_value = .38
    fibers.inputs["Distance"].default_value = .032
    copy_input(tree, shader.inputs["Normal"], fibers.inputs["Normal"])
    tree.links.new(weave.outputs["Fac"], fibers.inputs["Height"])
    tree.links.new(fibers.outputs[0], shader.inputs["Normal"])

    for name, value in (("Metallic", 0), ("Roughness", .88)):
        socket = shader.inputs[name]
        for link in list(socket.links):
            tree.links.remove(link)
        socket.default_value = value
    shader.inputs["Specular IOR Level"].default_value = .18
    shader.inputs["Sheen Tint"].default_value = (.22, .30, .4, 1)
    shader.inputs["Sheen Roughness"].default_value = .82

    # Keep each thread anchored at its original cut edge, with tapered loose ends.
    random = Random(42)
    fringe.data.bevel_depth = .014
    fringe.data.bevel_resolution = 0
    for strand in fringe.data.splines:
        root = strand.points[0].co.to_3d()
        length = random.uniform(.95, 1.46)
        sideways = random.uniform(-.045, .045)
        lift = random.uniform(-.03, .06)
        for index, point in enumerate(strand.points):
            t = index / (len(strand.points) - 1)
            location = root + (point.co.to_3d() - root) * length
            location += Vector((0, sideways * t, lift * t * t))
            point.co = (*location, 1)
            point.radius = (1 - .83 * t) * random.uniform(.8, 1.2)


def sabi_patch_layout():
    # Trace the cut edges in the 690 × 940 denim scan, using shared junctions.
    junctions = {
        "top_left": (0, 0), "top_middle": (185, 0), "top_right": (541, 0), "right_top": (689, 0),
        "left": (0, 458), "left_lower": (0, 570), "right": (689, 455), "right_lower": (689, 751),
        "bottom_left": (0, 939), "bottom_middle": (293, 939), "bottom_right": (689, 939),
        "a": (243, 211), "b": (570, 401), "c": (454, 450), "d": (251, 731),
        "e": (476, 580), "f": (104, 447),
    }
    joins = {
        ("top_middle", "a"): [(210, 78), (221, 135), (235, 181)],
        ("a", "f"): [(207, 240), (170, 275), (155, 319), (121, 372)],
        ("a", "b"): [(258, 265), (274, 318), (304, 357), (344, 375), (399, 387), (467, 395)],
        ("top_right", "b"): [(523, 47), (504, 112), (507, 163), (493, 221), (511, 239),
                             (540, 250), (552, 290), (550, 334), (558, 375)],
        ("b", "right"): [(610, 425), (651, 444)],
        ("b", "c"): [(527, 418), (486, 433)],
        ("left", "f"): [(24, 449), (72, 445)],
        ("f", "c"): [(183, 451), (264, 463), (331, 469), (392, 476), (420, 465)],
        ("c", "e"): [(463, 476), (476, 515), (463, 536), (475, 556)],
        ("e", "right_lower"): [(489, 620), (506, 667), (527, 685), (565, 692), (607, 711), (649, 729)],
        ("left_lower", "d"): [(45, 583), (113, 600), (164, 621), (211, 633), (233, 665), (249, 707)],
        ("d", "e"): [(294, 727), (325, 735), (339, 718), (361, 656), (380, 629),
                     (418, 615), (434, 593)],
        ("d", "bottom_middle"): [(248, 762), (259, 805), (275, 850), (288, 901)],
    }
    patches = [
        ("top_left", "top_middle", "a", "f", "left"),
        ("top_middle", "top_right", "b", "a"),
        ("top_right", "right_top", "right", "b"),
        ("a", "b", "c", "f"),
        ("left", "f", "c", "e", "d", "left_lower"),
        ("b", "right", "right_lower", "e", "c"),
        ("left_lower", "d", "bottom_middle", "bottom_left"),
        ("d", "e", "right_lower", "bottom_right", "bottom_middle"),
    ]

    def edge(start, end):
        interior = joins.get((start, end))
        if interior is None:
            interior = list(reversed(joins.get((end, start), [])))
        return [Vector(point) for point in [junctions[start], *interior, junctions[end]]]

    outlines = [[point for i, start in enumerate(patch)
                 for point in edge(start, patch[(i + 1) % len(patch)])[:-1]]
                for patch in patches]
    return outlines, [edge(start, end) for start, end in joins]


def sabi_denim_surface(band):
    mesh = band.data
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active.uv
    triangles = list(mesh.loop_triangles)
    points = [Vector((*uv[index].vector, 0)) for triangle in triangles for index in triangle.loops]
    faces = [(index, index + 1, index + 2) for index in range(0, len(points), 3)]
    lookup = BVHTree.FromPolygons(points, faces, all_triangles=True)
    uv_by_vertex = {loop.vertex_index: uv[loop.index].vector for loop in mesh.loops}
    edge_uses = Counter(loop.edge_index for loop in mesh.loops)
    neighbors = defaultdict(list)
    for edge in mesh.edges:
        if edge_uses[edge.index] == 1:
            a, b = edge.vertices
            neighbors[a].append(b)
            neighbors[b].append(a)
    first = next(iter(neighbors))
    boundary_vertices = [first]
    previous, current = first, neighbors[first][0]
    while current != first:
        boundary_vertices.append(current)
        following = next(vertex for vertex in neighbors[current] if vertex != previous)
        previous, current = current, following
    boundary = [Vector((uv_by_vertex[i].x * 689, (1 - uv_by_vertex[i].y) * 939)) for i in boundary_vertices]
    if sum(a.cross(b) for a, b in zip(boundary, boundary[1:] + boundary[:1])) < 0:
        boundary.reverse()

    def sample(pixel):
        u = min(.99998, max(.00002, pixel.x / 689))
        v = min(.99998, max(.00002, 1 - pixel.y / 939))
        hit, _, index, _ = lookup.ray_cast(Vector((u, v, 1)), Vector((0, 0, -1)))
        if index is None:
            hit, _, index, _ = lookup.find_nearest(Vector((u, v, 0)), .001)
        if index is None:
            raise ValueError(f"Sabi UV leaves the strap surface at {pixel}")
        triangle = triangles[index]
        source = points[index * 3:index * 3 + 3]
        vertices = [mesh.vertices[vertex] for vertex in triangle.vertices]
        location = barycentric_transform(hit, *source, *(vertex.co for vertex in vertices))
        normal = barycentric_transform(hit, *source, *(vertex.normal for vertex in vertices)).normalized()
        return location, normal

    return sample, boundary


def make_sabi_patches(band, outlines, sample, strap_boundary):
    vertices, faces, texcoords = [], [], []
    heights = (.104, .125, .109, .087, .113, .094, .103, .101)
    # Interior grid points keep each cut piece conforming to the old strap arch.
    grid = [Vector((x, y)) for y in range(12, 939, 18) for x in range(12, 689, 18)]
    for outline, height in zip(outlines, heights):
        center = sum(outline, Vector((0, 0))) / len(outline)
        # Leave an opening of a few scan pixels so the cut edges read at web scale.
        inset = [point.lerp(center, .014) for point in outline]
        boundary = []
        for i, start in enumerate(inset):
            end = inset[(i + 1) % len(inset)]
            count = max(1, math.ceil((end - start).length / 21))
            boundary.extend(start.lerp(end, j / count) for j in range(count))
        patch_face = list(range(len(boundary)))
        strap_face = list(range(len(boundary), len(boundary) + len(strap_boundary)))
        coords, _, triangles, _, _, source_faces = delaunay_2d_cdt(
            boundary + strap_boundary + grid, [], [patch_face, strap_face], 1, .0001, True,
        )
        triangles = [triangle for triangle, sources in zip(triangles, source_faces) if len(sources) == 2]
        used = {index for triangle in triangles for index in triangle}
        indices = {}
        normals = {}
        for index in sorted(used):
            pixel = coords[index]
            location, normal = sample(pixel)
            indices[index] = len(vertices)
            normals[index] = normal
            vertices.append(location + normal * height)
            texcoords.append((pixel.x / 689, 1 - pixel.y / 939))
        for triangle in triangles:
            a, b, c = (indices[index] for index in triangle)
            if (vertices[b] - vertices[a]).cross(vertices[c] - vertices[a]).dot(normals[triangle[0]]) < 0:
                b, c = c, b
            faces.append((a, b, c))

    name = "02b · Tám mảnh denim cắt ghép"
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new(name=band.data.uv_layers.active.name)
    uv.active_render = True
    for loop in mesh.loops:
        uv.uv[loop.index].vector = texcoords[loop.vertex_index]
    for face in mesh.polygons:
        face.use_smooth = True

    rim = bpy.data.materials.new("Mép cắt denim xanh xám")
    rim.use_nodes = True
    shader = shader_layers(surface_for(rim))[0]
    shader.inputs["Base Color"].default_value = (.135, .176, .226, 1)
    shader.inputs["Roughness"].default_value = .89
    mesh.materials.append(band.data.materials[0])
    mesh.materials.append(rim)
    patches = bpy.data.objects.new(name, mesh)
    band.users_collection[0].objects.link(patches)
    patches.matrix_world = band.matrix_world
    thickness = patches.modifiers.new("Độ dày từng mảnh vải", "SOLIDIFY")
    thickness.thickness = .069
    thickness.offset = -1
    thickness.use_rim_only = True
    thickness.material_offset_rim = 1

    # Reuse the fitted lower band as a continuous lining beneath the cut pieces.
    band.data.materials[0] = band.data.materials[1]
    lining = band.modifiers.new("Lưới lót nhẹ cho web", "DECIMATE")
    lining.ratio = .30
    band.modifiers.move(len(band.modifiers) - 1, 0)
    return patches


def make_sabi_patch_stitches(band, edge_material, paths, sample):
    thread = edge_material.copy()
    thread.name = "Chỉ vàng ghép denim"
    shader = shader_layers(surface_for(thread))[0]
    shader.inputs["Base Color"].default_value = (.95, .68, .24, 1)
    shader.inputs["Metallic"].default_value = .28
    shader.inputs["Roughness"].default_value = .44
    curve = bpy.data.curves.new(thread.name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = .020
    curve.bevel_resolution = 0
    curve.materials.append(thread)

    for pixels in paths:
        lengths = list(accumulate(((b - a).length for a, b in zip(pixels, pixels[1:])), initial=0))
        for distance in range(6, int(lengths[-1]) - 8, 16):
            stitch = curve.splines.new("POLY")
            stitch.points.add(2)
            for point, offset, lift, radius in zip(stitch.points, (0, 4, 8), (.103, .141, .103), (.65, 1, .65)):
                position = distance + offset
                segment = bisect_right(lengths, position) - 1
                direction = pixels[segment + 1] - pixels[segment]
                fraction = (position - lengths[segment]) / direction.length
                lateral = Vector((-direction.y, direction.x)).normalized()
                pixel = pixels[segment] + direction * fraction + lateral * (offset - 4)
                location, normal = sample(pixel)
                point.co = (*(location + normal * lift), 1)
                point.radius = radius

    stitches = bpy.data.objects.new("Đường chỉ ghép tám mảnh denim", curve)
    band.users_collection[0].objects.link(stitches)
    stitches.matrix_world = band.matrix_world
    return stitches


def refine_sabi_forefoot(sole, fabric):
    # Blender source units are centimetres; preserve the floor and heel profile.
    floor = min((sole.matrix_world @ vertex.co).z for vertex in sole.data.vertices)

    def smoothstep(start, end, value):
        t = min(1, max(0, (value - start) / (end - start)))
        return t * t * (3 - 2 * t)

    def profile(position):
        x, y, z = position
        height = min(1, max(0, (z - floor) / (3.2 - floor)))
        drop = .51 * smoothstep(.7, 8.7, x) * height
        # Round the corners into a shorter, flatter front outline.
        tip = smoothstep(10.05, 12.3, x)
        return Vector((x - .47 * tip, y + (y - .42) * .04 * tip, z - drop))

    for obj in (sole, *fabric):
        world = obj.matrix_world.copy()
        local = world.inverted()
        if obj.type == "MESH":
            for vertex in obj.data.vertices:
                vertex.co = local @ profile(world @ vertex.co)
            obj.data.update()
        else:
            for spline in obj.data.splines:
                for point in spline.points:
                    point.co = (*(local @ profile(world @ point.co.to_3d())), point.co.w)


def make_sabi_rivets(band, patches):
    # Rounded solid brass head with a darker rolled collar, in source centimetres.
    segments = 24
    profile = (
        (.235, -.035), (.260, -.017), (.267, .006), (.254, .027),
        (.232, .066), (.185, .102), (.119, .128), (.059, .140),
    )
    circle = [(math.cos(math.tau * i / segments), math.sin(math.tau * i / segments))
              for i in range(segments)]
    vertices = [(r * x, r * y, z) for r, z in profile for x, y in circle]
    crown = len(vertices)
    vertices.append((0, 0, .144))
    faces = [tuple(reversed(range(segments)))]
    for ring in range(len(profile) - 1):
        lower, upper = ring * segments, (ring + 1) * segments
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((lower + i, lower + j, upper + j, upper + i))
    last = (len(profile) - 1) * segments
    faces.extend((last + i, last + (i + 1) % segments, crown) for i in range(segments))

    mesh = bpy.data.meshes.new("Đinh đồng đầu vòm đặc")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for label, color, roughness in (
        ("Viền đinh đồng cổ", (.105, .062, .027, 1), .40),
        ("Đầu đinh đồng chải", (.31, .194, .083, 1), .31),
    ):
        material = bpy.data.materials.new(label)
        material.use_nodes = True
        shader = shader_layers(surface_for(material))[0]
        shader.inputs["Base Color"].default_value = color
        shader.inputs["Metallic"].default_value = .82
        shader.inputs["Roughness"].default_value = roughness
        mesh.materials.append(material)
    for face in mesh.polygons:
        face.use_smooth = face.index != 0
        face.material_index = int(face.index > 3 * segments)

    # Seat each cap on the deformed outer denim rather than on the lining.
    sample, _ = sabi_denim_surface(band)
    bpy.context.view_layer.update()
    surface = BVHTree.FromObject(patches, bpy.context.evaluated_depsgraph_get())
    to_patch = patches.matrix_world.inverted() @ band.matrix_world
    normal_to_world = band.matrix_world.to_3x3().inverted().transposed()
    rivets = []
    for side, heel_y, toe_y in (("sườn ngoài", 903, 891), ("sườn trong", 32, 45)):
        for end, pixel in (("gót", (47, heel_y)), ("mũi", (643, toe_y))):
            position, normal = sample(Vector(pixel))
            axis = (to_patch.to_3x3() @ normal).normalized()
            hit, _, _, _ = surface.ray_cast(to_patch @ position + axis * .65, -axis, .65)
            if hit is None:
                raise ValueError(f"Đinh Sabi tại {pixel} không chạm mặt denim")
            outward = (normal_to_world @ normal).normalized()
            rivet = bpy.data.objects.new(f"Đinh đồng đầu vòm · {side} · {end}", mesh)
            band.users_collection[0].objects.link(rivet)
            rivet.location = patches.matrix_world @ hit - outward * .018
            rivet.rotation_mode = "QUATERNION"
            rivet.rotation_quaternion = outward.to_track_quat("Z", "Y")
            rivets.append(rivet)
    return rivets


def preview(objects, path):
    scene = bpy.context.scene
    points = [obj.matrix_world @ Vector(corner) for obj in objects
              if obj.type in {"MESH", "CURVE"} for corner in obj.bound_box]
    low = Vector(min(point[i] for point in points) for i in range(3))
    high = Vector(max(point[i] for point in points) for i in range(3))
    center = (low + high) / 2
    direction = Vector((.5, -math.sqrt(.75), math.tan(math.radians(7))))
    scene.camera.location = center + direction * (max(high - low) * 2.3)
    scene.camera.rotation_euler = (center - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera.data.lens = 53
    scene.render.resolution_x, scene.render.resolution_y = 640, 420
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(path)
    scene.cycles.samples = 12
    bpy.ops.render.render(write_still=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("preview_dir", nargs="?", type=Path)
    parser.add_argument("--save-blend", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8
    scene.render.bake.target = "IMAGE_TEXTURES"

    for obj in scene.objects:
        if obj.name.startswith("Chiếc trái"):
            obj.hide_render = True
            for child in obj.children_recursive:
                child.hide_render = True

    objects = []
    for obj in scene.objects:
        if obj.type in {"MESH", "CURVE", "EMPTY"} and not obj.hide_render and not obj.name.startswith("Nền"):
            objects.append(obj)

    if args.preview_dir:
        preview(objects, args.preview_dir / f"{args.output.stem}-blender-original.png")
        scene.cycles.samples = 8
    band = scene.objects.get("02 · Quai denim chắp vá")
    fringe = scene.objects.get("06 · Sợi tưa mép denim")
    edge_stitches = scene.objects.get("03 · Đường may mép quai")
    patches = None
    if band and fringe and edge_stitches:
        finish_sabi_denim(band, fringe)
        outlines, paths = sabi_patch_layout()
        sample, strap_boundary = sabi_denim_surface(band)
        patches = make_sabi_patches(band, outlines, sample, strap_boundary)
        old_stitches = scene.objects.get("Mũi chỉ theo đường ghép denim")
        if old_stitches in objects:
            old_stitches.hide_set(True)
            old_stitches.hide_render = True
            objects.remove(old_stitches)
        edge_stitches.data.bevel_depth = .017
        edge_stitches.data.bevel_resolution = 0
        edge_material = edge_stitches.data.materials[0]
        edge_shader = shader_layers(surface_for(edge_material))[0]
        edge_shader.inputs["Base Color"].default_value = (.61, .54, .42, 1)
        seams = make_sabi_patch_stitches(band, edge_material, paths, sample)
        objects.extend((patches, seams))
        sole = scene.objects["01 · Đế gỗ"]
        old_rivets = [obj for obj in objects if obj.name.startswith(("04 · Đinh đồng", "05 · Đinh đồng"))]
        for obj in old_rivets:
            obj.hide_set(True)
            obj.hide_render = True
            objects.remove(obj)
        refine_sabi_forefoot(sole, (band, patches, edge_stitches, fringe, seams))
        objects.extend(make_sabi_rivets(band, patches))

    uyen_band = scene.objects.get("02 · Quai gấm chuyển màu thêu hoa")
    if uyen_band:
        sole = scene.objects["01 · Đế gỗ"]
        heel_pad = scene.objects.get("04 · Miếng lót đế gót")
        finish_uyen_moc_colors(
            sole, uyen_band, scene.objects.get("03 · Viền gập của quai"),
            scene.objects.get("03b · Mũi chỉ ở mép gấm"), heel_pad,
        )
        refine_uyen_moc_heel(sole, heel_pad)
        objects.append(make_uyen_moc_heel_applique(sole))

    surface_materials = {material for obj in objects if obj.type == "MESH"
                         for material in obj.data.materials if material}
    for material in surface_materials:
        finish_surface(material)
    if args.save_blend:
        select(objects)
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(args.save_blend))
    for obj in objects:
        if obj.type == "MESH" and obj.data.materials:
            bake_object(obj, resolution=1024 if obj == patches else None)
    if args.preview_dir:
        preview(objects, args.preview_dir / f"{args.output.stem}-blender-baked.png")

    select(objects)
    bpy.ops.export_scene.gltf(filepath=str(args.output), export_format="GLB", use_selection=True,
                              export_animations=False, export_image_format="AUTO")


if __name__ == "__main__":
    main()
