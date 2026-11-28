"""Bake one product blend and export a self-contained showcase GLB.

blender -b input.blend -t 4 -P scripts/bake-showcase.py -- output.glb [preview-dir]
"""
import math
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector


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


def bake_object(obj):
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
    elif name.startswith(("Gấm trắng", "Uyển Mộc · gấm")):
        kind, contrast, relief, roughness = "brocade", .13, .009, .76
    elif name.startswith(("Da đen", "Da nâu", "Da lông")):
        kind, contrast, relief, roughness = "leather", .22, .012, .72
    else:
        return

    tree = material.node_tree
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

    # The existing color map carries the patchwork, seam and stitch colors.
    thread_value = tree.nodes.new("ShaderNodeMath")
    thread_value.operation = "MULTIPLY_ADD"
    thread_value.inputs[1].default_value = .29
    thread_value.inputs[2].default_value = .78
    tree.links.new(weave.outputs["Fac"], thread_value.inputs[0])
    cloth = tree.nodes.new("ShaderNodeMixRGB")
    cloth.blend_type = "MULTIPLY"
    cloth.inputs[0].default_value = 1
    copy_input(tree, shader.inputs["Base Color"], cloth.inputs[1])
    tree.links.new(thread_value.outputs[0], cloth.inputs[2])
    tree.links.new(cloth.outputs[0], shader.inputs["Base Color"])

    fibers = tree.nodes.new("ShaderNodeBump")
    fibers.inputs["Strength"].default_value = .38
    fibers.inputs["Distance"].default_value = .032
    copy_input(tree, shader.inputs["Normal"], fibers.inputs["Normal"])
    tree.links.new(weave.outputs["Fac"], fibers.inputs["Height"])
    tree.links.new(fibers.outputs[0], shader.inputs["Normal"])

    metallic = tree.nodes.new("ShaderNodeMath")
    metallic.operation = "MULTIPLY"
    metallic.inputs[1].default_value = .3
    copy_input(tree, shader.inputs["Metallic"], metallic.inputs[0])
    tree.links.new(metallic.outputs[0], shader.inputs["Metallic"])
    shader.inputs["Roughness"].default_value = .88
    shader.inputs["Specular IOR Level"].default_value = .18
    shader.inputs["Sheen Tint"].default_value = (.22, .30, .4, 1)
    shader.inputs["Sheen Roughness"].default_value = .82

    # Keep each thread anchored at its original cut edge, with tapered loose ends.
    random = Random(42)
    fringe.data.bevel_depth = .014
    fringe.data.bevel_resolution = 2
    for strand in fringe.data.splines:
        root = strand.points[0].co.to_3d()
        length = random.uniform(1.45, 2.35)
        sideways = random.uniform(-.064, .064)
        lift = random.uniform(-.04, .1)
        for index, point in enumerate(strand.points):
            t = index / (len(strand.points) - 1)
            location = root + (point.co.to_3d() - root) * length
            location += Vector((0, sideways * t, lift * t * t))
            point.co = (*location, 1)
            point.radius = (1 - .83 * t) * random.uniform(.8, 1.2)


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
    output, *preview_dirs = sys.argv[sys.argv.index("--") + 1:]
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

    if preview_dirs:
        preview(objects, Path(preview_dirs[0]) / f"{Path(output).stem}-blender-original.png")
        scene.cycles.samples = 8
    band = scene.objects.get("02 · Quai denim chắp vá")
    fringe = scene.objects.get("06 · Sợi tưa mép denim")
    if band and fringe:
        finish_sabi_denim(band, fringe)

    surface_materials = {material for obj in objects if obj.type == "MESH"
                         for material in obj.data.materials if material}
    for material in surface_materials:
        finish_surface(material)
    for obj in objects:
        if obj.type == "MESH" and obj.data.materials:
            bake_object(obj)
    if preview_dirs:
        preview(objects, Path(preview_dirs[0]) / f"{Path(output).stem}-blender-baked.png")

    select(objects)
    bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", use_selection=True,
                              export_animations=False, export_image_format="AUTO")


if __name__ == "__main__":
    main()
