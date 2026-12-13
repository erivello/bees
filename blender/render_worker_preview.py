"""Render the worker bee previews that the PR shows for approval (issue #80).

Run headless with Blender, after the models have been generated:

    blender -b --python-exit-code 1 -P blender/render_worker_preview.py

It imports ``public/models/worker-bee.glb`` exactly as shipped and writes four
PNGs under ``docs/screenshots/80/``: the side, the top, the underside and the
bee on a comb at real scale. The renders are not part of ``npm run models`` and
are not committed by the script's own logic; they are screenshots for review.
"""

import json
import math
import os

import bpy
from mathutils import Vector

MM_TO_M = 0.001
RESOLUTION_X = 800
RESOLUTION_Y = 500
CYCLES_SAMPLES = 48


def repo_root():
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_dimensions():
    with open(os.path.join(repo_root(), "shared", "dimensions.json"), encoding="utf-8") as file:
        return json.load(file)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def import_worker():
    path = os.path.join(repo_root(), "public", "models", "worker-bee.glb")
    bpy.ops.import_scene.gltf(filepath=path)
    root = bpy.data.objects.get("WorkerBee")
    if root is None:
        raise RuntimeError("worker-bee.glb has no WorkerBee root node.")
    # The app draws the bees without casting shadows, so the preview matches it.
    for obj in [root, *root.children_recursive]:
        obj.visible_shadow = False
    return root


def duplicate_hierarchy(root):
    mapping = {}
    for obj in [root, *root.children_recursive]:
        copy = obj.copy()
        if obj.data is not None:
            copy.data = obj.data.copy()
        bpy.context.collection.objects.link(copy)
        mapping[obj] = copy
    for original, copy in mapping.items():
        if original.parent in mapping:
            copy.parent = mapping[original.parent]
            copy.matrix_parent_inverse = original.matrix_parent_inverse.copy()
    return mapping[root]


def world_bounds(objects):
    minimum = Vector((math.inf, math.inf, math.inf))
    maximum = Vector((-math.inf, -math.inf, -math.inf))
    for obj in objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            point = obj.matrix_world @ Vector(corner)
            minimum = Vector((min(minimum[i], point[i]) for i in range(3)))
            maximum = Vector((max(maximum[i], point[i]) for i in range(3)))
    return minimum, maximum


def add_camera(name, location, target, *, orthographic=False, ortho_scale=0.02, lens=55.0):
    camera_data = bpy.data.cameras.new(name)
    camera_data.type = "ORTHO" if orthographic else "PERSP"
    camera_data.ortho_scale = ortho_scale
    camera_data.lens = lens
    camera_data.clip_start = 0.0005
    camera_data.clip_end = 10.0
    camera = bpy.data.objects.new(name, camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = location
    direction = Vector(target) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = camera
    return camera


def add_lighting():
    world = bpy.context.scene.world
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (0.82, 0.82, 0.8, 1.0)
    background.inputs["Strength"].default_value = 0.35

    key_data = bpy.data.lights.new("Key", "SUN")
    key_data.energy = 2.5
    key_data.angle = math.radians(8.0)
    key = bpy.data.objects.new("Key", key_data)
    bpy.context.collection.objects.link(key)
    key.rotation_euler = (Vector((0.0, 0.0, 0.003)) - Vector((0.03, -0.04, 0.05))).to_track_quat("-Z", "Y").to_euler()

    fill_data = bpy.data.lights.new("Fill", "SUN")
    fill_data.energy = 0.9
    fill_data.angle = math.radians(25.0)
    fill = bpy.data.objects.new("Fill", fill_data)
    bpy.context.collection.objects.link(fill)
    fill.rotation_euler = (Vector((0.0, 0.0, 0.003)) - Vector((-0.04, 0.03, 0.02))).to_track_quat("-Z", "Y").to_euler()


def write_material(name, colour, roughness):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = (*colour, 1.0)
    principled.inputs["Roughness"].default_value = roughness
    return material


def build_comb(dimensions):
    """A patch of open hexagonal cells, from the shared comb measures."""
    cell_size = dimensions["comb"]["cellSize"] * MM_TO_M
    cell_depth = dimensions["comb"]["cellDepth"] * MM_TO_M
    cell_radius = (cell_size / 2.0) / math.cos(math.pi / 6.0)
    wax = write_material("PreviewWax", (0.42, 0.23, 0.06), 0.75)

    columns = 12
    rows = 9
    horizontal = cell_size
    vertical = cell_size * (math.sqrt(3.0) / 2.0)

    cells = []
    for row in range(rows):
        for column in range(columns):
            x = (column - (columns - 1) / 2.0) * horizontal + (row % 2) * horizontal / 2.0
            y = (row - (rows - 1) / 2.0) * vertical
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=6,
                radius=cell_radius,
                depth=cell_depth,
                end_fill_type="NOTHING",
                location=(x, y, cell_depth / 2.0),
            )
            cell = bpy.context.active_object
            cell.data.materials.append(wax)
            cells.append(cell)

    bpy.ops.object.select_all(action="DESELECT")
    for cell in cells:
        cell.select_set(True)
    bpy.context.view_layer.objects.active = cells[0]
    bpy.ops.object.join()
    comb = bpy.context.active_object
    comb.name = "PreviewComb"

    # A thin back plate so the cells read as a comb face rather than a cage.
    bpy.ops.mesh.primitive_cube_add(
        size=1.0,
        location=(0.0, 0.0, -0.0004),
    )
    plate = bpy.context.active_object
    plate.scale = (
        columns * horizontal / 2.0 + cell_size,
        rows * vertical / 2.0 + cell_size,
        0.0004,
    )
    plate.data.materials.append(wax)
    return comb, cell_depth


def configure_render():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = CYCLES_SAMPLES
    scene.cycles.use_denoising = True
    scene.render.resolution_x = RESOLUTION_X
    scene.render.resolution_y = RESOLUTION_Y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.compression = 95
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"


def render_to(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"Wrote {path}")


def render_orthographic_views(worker):
    minimum, maximum = world_bounds([worker, *worker.children_recursive])
    centre = (minimum + maximum) / 2.0

    outputs = os.path.join(repo_root(), "docs", "screenshots", "80")
    views = [
        (
            "worker-side.png",
            (maximum.x + 0.04, centre.y, centre.z + 0.001),
            (centre.x, centre.y, centre.z),
            0.019,
        ),
        (
            "worker-top.png",
            (centre.x, centre.y, maximum.z + 0.04),
            (centre.x, centre.y, centre.z),
            0.024,
        ),
        (
            "worker-underside.png",
            (centre.x, centre.y, minimum.z - 0.04),
            (centre.x, centre.y, centre.z),
            0.024,
        ),
    ]

    for name, location, target, scale in views:
        for obj in list(bpy.data.objects):
            if obj.type == "CAMERA":
                bpy.data.objects.remove(obj, do_unlink=True)
        add_camera(name, location, target, orthographic=True, ortho_scale=scale)
        render_to(os.path.join(outputs, name))


def render_on_comb(worker, dimensions):
    for obj in [worker, *worker.children_recursive]:
        obj.hide_render = True

    comb, cell_depth = build_comb(dimensions)
    placements = [
        (-0.018, 0.008, 0.4),
        (0.004, -0.006, -1.1),
        (0.013, 0.014, 2.3),
    ]
    for x, y, heading in placements:
        bee = duplicate_hierarchy(worker)
        for obj in [bee, *bee.children_recursive]:
            obj.hide_render = False
        bee.location = (x, y, cell_depth)
        bee.rotation_euler = (0.0, 0.0, heading)

    add_camera(
        "CombCamera",
        (0.046, -0.056, 0.048),
        (0.0, 0.0, cell_depth * 0.4),
        orthographic=False,
        lens=52.0,
    )
    outputs = os.path.join(repo_root(), "docs", "screenshots", "80")
    render_to(os.path.join(outputs, "worker-on-comb.png"))


def main():
    dimensions = load_dimensions()
    clear_scene()
    configure_render()
    add_lighting()
    worker = import_worker()
    render_orthographic_views(worker)
    render_on_comb(worker, dimensions)


if __name__ == "__main__":
    main()
