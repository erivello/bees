"""Generate the Bees 3D models from the shared Dadant-Blatt measurements.

Run headless with:

    npm run models

The script reads ``shared/dimensions.json`` (millimetres) and writes GLBs to
``public/models/``. Units are converted to metres and the exporter keeps Y up,
as required by ADR-0002.

GLB node contract (the TypeScript code looks these names up):

Brood box — ``public/models/brood-box.glb``:
  - ``BroodBox``             root node of the open brood box
  - ``BroodBox_WallFront``   wall at the front (+Z after the Y-up export)
  - ``BroodBox_WallBack``    wall at the back (-Z after the Y-up export)
  - ``BroodBox_WallLeft``    wall on the left (-X)
  - ``BroodBox_WallRight``   wall on the right (+X)

Brood frame — ``public/models/brood-frame.glb``:
  - ``BroodFrame``              root node of one empty brood frame
  - ``BroodFrame_TopBar``       top bar
  - ``BroodFrame_SideBarLeft``  left side bar
  - ``BroodFrame_SideBarRight`` right side bar
  - ``BroodFrame_BottomBar``    bottom bar

Screened bottom board — ``public/models/bottom-board.glb``:
  - ``BottomBoard``           root node of the bottom board
  - ``BottomBoard_RimFront``  front rim with the entrance gap
  - ``BottomBoard_RimBack``   back rim
  - ``BottomBoard_RimLeft``   left rim
  - ``BottomBoard_RimRight``  right rim
  - ``BottomBoard_Screen``    varroa screen

Removable tray — ``public/models/tray.glb``:
  - ``Tray``       root node of the tray
  - ``Tray_Base``  tray body

Landing board — ``public/models/landing-board.glb``:
  - ``LandingBoard``       root node of the landing board
  - ``LandingBoard_Board`` board mesh

Entrance reducer — ``public/models/entrance-reducer.glb``:
  - ``EntranceReducer``        root node of the entrance reducer
  - ``EntranceReducer_Left``   left half, leaving the entrance opening
  - ``EntranceReducer_Right``  right half, leaving the entrance opening

Keep these names stable: the app loads the model by file and looks up the root
node by name.
"""

import json
import os

import bpy

MM_TO_M = 0.001

BROOD_BOX_FILE = "brood-box.glb"
BROOD_FRAME_FILE = "brood-frame.glb"
BOTTOM_BOARD_FILE = "bottom-board.glb"
TRAY_FILE = "tray.glb"
LANDING_BOARD_FILE = "landing-board.glb"
ENTRANCE_REDUCER_FILE = "entrance-reducer.glb"


def repo_root():
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_dimensions():
    path = os.path.join(repo_root(), "shared", "dimensions.json")
    with open(path, encoding="utf-8") as dimensions_file:
        return json.load(dimensions_file)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_boxes(name, boxes, material):
    vertices = []
    faces = []

    for minimum, maximum in boxes:
        min_x, min_y, min_z = minimum
        max_x, max_y, max_z = maximum
        offset = len(vertices)

        vertices.extend(
            [
                (min_x, min_y, min_z),
                (max_x, min_y, min_z),
                (max_x, max_y, min_z),
                (min_x, max_y, min_z),
                (min_x, min_y, max_z),
                (max_x, min_y, max_z),
                (max_x, max_y, max_z),
                (min_x, max_y, max_z),
            ]
        )
        faces.extend(
            [
                (offset + 0, offset + 1, offset + 2, offset + 3),
                (offset + 4, offset + 5, offset + 6, offset + 7),
                (offset + 0, offset + 1, offset + 5, offset + 4),
                (offset + 1, offset + 2, offset + 6, offset + 5),
                (offset + 2, offset + 3, offset + 7, offset + 6),
                (offset + 3, offset + 0, offset + 4, offset + 7),
            ]
        )

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    return obj


def add_box(name, minimum, maximum, material):
    return add_boxes(name, [(minimum, maximum)], material)


def make_material(name, base_color, roughness, metallic=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled is not None:
        principled.inputs["Base Color"].default_value = (*base_color, 1.0)
        principled.inputs["Roughness"].default_value = roughness
        principled.inputs["Metallic"].default_value = metallic
    return material


def make_wood_material():
    return make_material("HiveWood", (0.55, 0.36, 0.18), 0.8)


def make_screen_material():
    return make_material("HiveScreen", (0.25, 0.25, 0.25), 0.4, metallic=0.8)


def make_root(name):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    return root


def parent_parts(root, parts):
    for part in parts:
        part.parent = root


def build_brood_box(box):
    material = make_wood_material()

    internal_length = box["internalLength"] * MM_TO_M
    internal_width = box["internalWidth"] * MM_TO_M
    wall_height = box["wallHeight"] * MM_TO_M
    wall_thickness = box["wallThickness"] * MM_TO_M

    external_length = internal_length + 2 * wall_thickness
    external_width = internal_width + 2 * wall_thickness
    wall_top = wall_height

    half_length = external_length / 2
    half_width = external_width / 2
    half_internal_width = internal_width / 2

    parts = [
        add_box(
            "BroodBox_WallFront",
            (-half_length, -half_width, 0.0),
            (half_length, -half_width + wall_thickness, wall_top),
            material,
        ),
        add_box(
            "BroodBox_WallBack",
            (-half_length, half_width - wall_thickness, 0.0),
            (half_length, half_width, wall_top),
            material,
        ),
        add_box(
            "BroodBox_WallLeft",
            (-half_length, -half_internal_width, 0.0),
            (-half_length + wall_thickness, half_internal_width, wall_top),
            material,
        ),
        add_box(
            "BroodBox_WallRight",
            (half_length - wall_thickness, -half_internal_width, 0.0),
            (half_length, half_internal_width, wall_top),
            material,
        ),
    ]

    root = make_root("BroodBox")
    parent_parts(root, parts)
    return root, parts


def build_brood_frame(frame, box):
    material = make_wood_material()

    frame_width = box["frameWidth"] * MM_TO_M
    frame_height = box["frameHeight"] * MM_TO_M
    top_bar_length = box["topBarLength"] * MM_TO_M

    top_bar_thickness = frame["topBarThickness"] * MM_TO_M
    top_bar_depth = frame["topBarDepth"] * MM_TO_M
    side_bar_thickness = frame["sideBarThickness"] * MM_TO_M
    side_bar_depth = frame["sideBarDepth"] * MM_TO_M
    bottom_bar_thickness = frame["bottomBarThickness"] * MM_TO_M
    bottom_bar_depth = frame["bottomBarDepth"] * MM_TO_M

    half_frame_width = frame_width / 2
    half_top_bar_length = top_bar_length / 2
    half_top_bar_depth = top_bar_depth / 2
    half_side_bar_depth = side_bar_depth / 2
    half_bottom_bar_depth = bottom_bar_depth / 2
    top_bar_bottom = frame_height - top_bar_thickness
    side_bar_right = half_frame_width - side_bar_thickness

    parts = [
        add_box(
            "BroodFrame_TopBar",
            (-half_top_bar_length, -half_top_bar_depth, top_bar_bottom),
            (half_top_bar_length, half_top_bar_depth, frame_height),
            material,
        ),
        add_box(
            "BroodFrame_SideBarLeft",
            (-half_frame_width, -half_side_bar_depth, bottom_bar_thickness),
            (-side_bar_right, half_side_bar_depth, top_bar_bottom),
            material,
        ),
        add_box(
            "BroodFrame_SideBarRight",
            (side_bar_right, -half_side_bar_depth, bottom_bar_thickness),
            (half_frame_width, half_side_bar_depth, top_bar_bottom),
            material,
        ),
        add_box(
            "BroodFrame_BottomBar",
            (-half_frame_width, -half_bottom_bar_depth, 0.0),
            (half_frame_width, half_bottom_bar_depth, bottom_bar_thickness),
            material,
        ),
    ]

    root = make_root("BroodFrame")
    parent_parts(root, parts)
    return root, parts


def build_bottom_board(board, reducer):
    wood = make_wood_material()
    screen = make_screen_material()

    length = board["length"] * MM_TO_M
    width = board["width"] * MM_TO_M
    height = board["height"] * MM_TO_M
    rim_width = board["rimWidth"] * MM_TO_M
    screen_thickness = board["screenThickness"] * MM_TO_M
    entrance_width = reducer["width"] * MM_TO_M
    entrance_height = reducer["height"] * MM_TO_M

    if entrance_width >= length:
        raise ValueError("The entrance must be narrower than the bottom board.")
    if entrance_height >= height:
        raise ValueError("The entrance must be shorter than the bottom board rim.")

    half_length = length / 2
    half_width = width / 2
    inner_half_length = half_length - rim_width
    inner_half_width = half_width - rim_width
    half_entrance_width = entrance_width / 2
    entrance_bottom = height - entrance_height
    screen_bottom = entrance_bottom - screen_thickness
    front_rim_back = -half_width + rim_width

    if screen_bottom < board["trayHeight"] * MM_TO_M:
        raise ValueError("The tray must fit below the screen.")

    parts = [
        add_boxes(
            "BottomBoard_RimFront",
            [
                (
                    (-half_length, -half_width, 0.0),
                    (half_length, front_rim_back, entrance_bottom),
                ),
                (
                    (-half_length, -half_width, entrance_bottom),
                    (-half_entrance_width, front_rim_back, height),
                ),
                (
                    (half_entrance_width, -half_width, entrance_bottom),
                    (half_length, front_rim_back, height),
                ),
            ],
            wood,
        ),
        add_box(
            "BottomBoard_RimBack",
            (-half_length, half_width - rim_width, 0.0),
            (half_length, half_width, height),
            wood,
        ),
        add_box(
            "BottomBoard_RimLeft",
            (-half_length, -inner_half_width, 0.0),
            (-inner_half_length, inner_half_width, height),
            wood,
        ),
        add_box(
            "BottomBoard_RimRight",
            (inner_half_length, -inner_half_width, 0.0),
            (half_length, inner_half_width, height),
            wood,
        ),
        add_box(
            "BottomBoard_Screen",
            (-inner_half_length, -inner_half_width, screen_bottom),
            (inner_half_length, inner_half_width, entrance_bottom),
            screen,
        ),
    ]

    root = make_root("BottomBoard")
    parent_parts(root, parts)
    return root, parts


def build_tray(board):
    material = make_wood_material()

    length = board["trayLength"] * MM_TO_M
    width = board["trayWidth"] * MM_TO_M
    height = board["trayHeight"] * MM_TO_M

    parts = [
        add_box(
            "Tray_Base",
            (-length / 2, -width / 2, 0.0),
            (length / 2, width / 2, height),
            material,
        )
    ]

    root = make_root("Tray")
    parent_parts(root, parts)
    return root, parts


def build_landing_board(landing):
    material = make_wood_material()

    length = landing["length"] * MM_TO_M
    depth = landing["depth"] * MM_TO_M
    thickness = landing["thickness"] * MM_TO_M

    parts = [
        add_box(
            "LandingBoard_Board",
            (-length / 2, -depth / 2, 0.0),
            (length / 2, depth / 2, thickness),
            material,
        )
    ]

    root = make_root("LandingBoard")
    parent_parts(root, parts)
    return root, parts


def build_entrance_reducer(reducer):
    material = make_wood_material()

    width = reducer["width"] * MM_TO_M
    height = reducer["height"] * MM_TO_M
    thickness = reducer["thickness"] * MM_TO_M
    opening_width = reducer["openingWidth"] * MM_TO_M

    half_width = width / 2
    half_opening = opening_width / 2
    half_thickness = thickness / 2

    parts = [
        add_box(
            "EntranceReducer_Left",
            (-half_width, -half_thickness, 0.0),
            (-half_opening, half_thickness, height),
            material,
        ),
        add_box(
            "EntranceReducer_Right",
            (half_opening, -half_thickness, 0.0),
            (half_width, half_thickness, height),
            material,
        ),
    ]

    root = make_root("EntranceReducer")
    parent_parts(root, parts)
    return root, parts


def export_glb(file_name, root, parts):
    output_dir = os.path.join(repo_root(), "public", "models")
    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(output_dir, file_name)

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
    print(f"Wrote {output_path}")
    return output_path


def generate_model(file_name, builder, *args):
    clear_scene()
    root, parts = builder(*args)
    return export_glb(file_name, root, parts)


def main():
    dimensions = load_dimensions()
    if dimensions.get("units") != "millimetres":
        raise ValueError('dimensions.json must use "millimetres".')

    box = dimensions["broodBox"]
    board = dimensions["bottomBoard"]
    reducer = dimensions["entranceReducer"]

    generate_model(BROOD_BOX_FILE, build_brood_box, box)
    generate_model(BROOD_FRAME_FILE, build_brood_frame, dimensions["broodFrame"], box)
    generate_model(BOTTOM_BOARD_FILE, build_bottom_board, board, reducer)
    generate_model(TRAY_FILE, build_tray, board)
    generate_model(LANDING_BOARD_FILE, build_landing_board, dimensions["landingBoard"])
    generate_model(ENTRANCE_REDUCER_FILE, build_entrance_reducer, reducer)


if __name__ == "__main__":
    main()
