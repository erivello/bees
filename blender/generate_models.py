"""Generate the Bees 3D models from the shared Dadant-Blatt measurements.

Run headless with:

    npm run models

The script reads ``shared/dimensions.json`` (millimetres) and writes GLBs to
``public/models/``. Units are converted to metres and the exporter keeps Y up,
as required by ADR-0002.

GLB node contract (the TypeScript code looks these names up):

Brood box — ``public/models/brood-box.glb``:
  - ``BroodBox``             root node of the brood box
  - ``BroodBox_Floor``       solid floor
  - ``BroodBox_WallFront``   wall at the front (+Z after the Y-up export)
  - ``BroodBox_WallBack``    wall at the back (-Z after the Y-up export)
  - ``BroodBox_WallLeft``    wall on the left (-X)
  - ``BroodBox_WallRight``   wall on the right (+X)

Keep these names stable: the app loads the model by file and looks up the root
node by name.
"""

import json
import os

import bpy

MM_TO_M = 0.001
MODEL_FILE = "brood-box.glb"


def repo_root():
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_dimensions():
    path = os.path.join(repo_root(), "shared", "dimensions.json")
    with open(path, encoding="utf-8") as dimensions_file:
        return json.load(dimensions_file)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_box(name, minimum, maximum, material):
    min_x, min_y, min_z = minimum
    max_x, max_y, max_z = maximum

    vertices = [
        (min_x, min_y, min_z),
        (max_x, min_y, min_z),
        (max_x, max_y, min_z),
        (min_x, max_y, min_z),
        (min_x, min_y, max_z),
        (max_x, min_y, max_z),
        (max_x, max_y, max_z),
        (min_x, max_y, max_z),
    ]
    faces = [
        (0, 1, 2, 3),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ]

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    return obj


def make_wood_material():
    material = bpy.data.materials.new("BroodBoxWood")
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled is not None:
        principled.inputs["Base Color"].default_value = (0.55, 0.36, 0.18, 1.0)
        principled.inputs["Roughness"].default_value = 0.8
    return material


def build_brood_box(box):
    material = make_wood_material()

    internal_length = box["internalLength"] * MM_TO_M
    internal_width = box["internalWidth"] * MM_TO_M
    wall_height = box["wallHeight"] * MM_TO_M
    wall_thickness = box["wallThickness"] * MM_TO_M
    floor_thickness = box["floorThickness"] * MM_TO_M

    external_length = internal_length + 2 * wall_thickness
    external_width = internal_width + 2 * wall_thickness
    floor_top = floor_thickness
    wall_top = floor_top + wall_height

    half_length = external_length / 2
    half_width = external_width / 2
    half_internal_width = internal_width / 2

    parts = [
        add_box(
            "BroodBox_Floor",
            (-half_length, -half_width, 0.0),
            (half_length, half_width, floor_top),
            material,
        ),
        add_box(
            "BroodBox_WallFront",
            (-half_length, -half_width, floor_top),
            (half_length, -half_width + wall_thickness, wall_top),
            material,
        ),
        add_box(
            "BroodBox_WallBack",
            (-half_length, half_width - wall_thickness, floor_top),
            (half_length, half_width, wall_top),
            material,
        ),
        add_box(
            "BroodBox_WallLeft",
            (-half_length, -half_internal_width, floor_top),
            (-half_length + wall_thickness, half_internal_width, wall_top),
            material,
        ),
        add_box(
            "BroodBox_WallRight",
            (half_length - wall_thickness, -half_internal_width, floor_top),
            (half_length, half_internal_width, wall_top),
            material,
        ),
    ]

    root = bpy.data.objects.new("BroodBox", None)
    bpy.context.collection.objects.link(root)

    for part in parts:
        part.parent = root

    return root, parts


def export_glb(root, parts):
    output_dir = os.path.join(repo_root(), "public", "models")
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, MODEL_FILE)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in [root, *parts]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root

    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_animations=False,
    )
    return output_path


def main():
    clear_scene()
    dimensions = load_dimensions()
    root, parts = build_brood_box(dimensions["broodBox"])
    output_path = export_glb(root, parts)
    print(f"Wrote {output_path}")


if __name__ == "__main__":
    main()
