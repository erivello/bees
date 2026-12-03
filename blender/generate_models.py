"""Generate the Bees 3D models from the shared Dadant-Blatt measurements.

Run headless with:

    npm run models

The script reads ``shared/dimensions.json`` (millimetres) and writes GLBs to
``public/models/``. Units are converted to metres and the exporter keeps Y up,
as required by ADR-0002.

GLB node contract (the TypeScript code looks these names up):

Brood box — ``public/models/brood-box.glb``:
  - ``BroodBox``             root node of the open brood box
  - ``BroodBox_WallFront``   front wall (+Z), with the top-bar rebate
  - ``BroodBox_WallBack``    back wall (-Z), with the top-bar rebate
  - ``BroodBox_WallLeft``    wall on the left (-X)
  - ``BroodBox_WallRight``   wall on the right (+X)
  - ``BroodBox_CastellationsFront`` notched metal spacer on the front rebate
  - ``BroodBox_CastellationsBack``  notched metal spacer on the back rebate

Brood frame — ``public/models/brood-frame.glb``:
  - ``BroodFrame``              root node of one empty brood frame
  - ``BroodFrame_TopBar``       top bar with its two thinned lugs
  - ``BroodFrame_SideBarLeft``  left side bar
  - ``BroodFrame_SideBarRight`` right side bar
  - ``BroodFrame_BottomBar``    bottom bar

Screened bottom board — ``public/models/bottom-board.glb``:
  - ``BottomBoard``           root node of the bottom board
  - ``BottomBoard_RimFront``  front rim with the entrance gap
  - ``BottomBoard_RimBack``   back rim with a slot to slide the tray out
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

Queen excluder — ``public/models/queen-excluder.glb``:
  - ``QueenExcluder``       root node of the queen excluder
  - ``QueenExcluder_Rim``   wooden rim
  - ``QueenExcluder_Bars``  metal bars

Super box — ``public/models/super-box.glb``:
  - ``SuperBox``             root node of the open super
  - ``SuperBox_WallFront``   front wall (+Z), with the top-bar rebate
  - ``SuperBox_WallBack``    back wall (-Z), with the top-bar rebate
  - ``SuperBox_WallLeft``    wall on the left (-X)
  - ``SuperBox_WallRight``   wall on the right (+X)
  - ``SuperBox_CastellationsFront`` notched metal spacer on the front rebate
  - ``SuperBox_CastellationsBack``  notched metal spacer on the back rebate

Super frame — ``public/models/super-frame.glb``:
  - ``SuperFrame``              root node of one empty super frame
  - ``SuperFrame_TopBar``       top bar with its two thinned lugs
  - ``SuperFrame_SideBarLeft``  left side bar
  - ``SuperFrame_SideBarRight`` right side bar
  - ``SuperFrame_BottomBar``    bottom bar

Inner cover — ``public/models/inner-cover.glb``:
  - ``InnerCover``        root node of the inner cover
  - ``InnerCover_Board``  board with the central hole

Roof — ``public/models/roof.glb``:
  - ``Roof``              root node of the metal roof
  - ``Roof_Top``          metal top sheet
  - ``Roof_SkirtFront``   front skirt (+Z after the Y-up export)
  - ``Roof_SkirtBack``    back skirt (-Z after the Y-up export)
  - ``Roof_SkirtLeft``    left skirt (-X)
  - ``Roof_SkirtRight``   right skirt (+X)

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
QUEEN_EXCLUDER_FILE = "queen-excluder.glb"
SUPER_BOX_FILE = "super-box.glb"
SUPER_FRAME_FILE = "super-frame.glb"
INNER_COVER_FILE = "inner-cover.glb"
ROOF_FILE = "roof.glb"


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


def make_metal_material():
    return make_material("HiveMetal", (0.72, 0.73, 0.75), 0.35, metallic=0.9)


def make_root(name):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    return root


def parent_parts(root, parts):
    for part in parts:
        part.parent = root


def frame_centres(box):
    count = box["frameCount"]
    spacing = box["frameSpacing"] * MM_TO_M
    first = -((count - 1) * spacing) / 2
    return [first + index * spacing for index in range(count)]


def build_box(root_name, box, frame, rest):
    """Build an open box with the cold-way top-bar rebates and castellations.

    The frames are cold-way: their top bars run front to back (Blender Y) and
    the lugs rest on a shelf cut into the front and back walls. The notched
    metal castellation strips on those shelves set the frame spacing.
    """
    wood = make_wood_material()
    metal = make_metal_material()

    internal_width = box["internalWidth"] * MM_TO_M
    internal_depth = box["internalDepth"] * MM_TO_M
    wall_height = box["wallHeight"] * MM_TO_M
    wall_thickness = box["wallThickness"] * MM_TO_M
    rebate_depth = rest["rebateDepth"] * MM_TO_M
    bee_space = rest["beeSpace"] * MM_TO_M
    lug_thickness = frame["lugThickness"] * MM_TO_M
    castellation_thickness = rest["castellationThickness"] * MM_TO_M
    castellation_height = rest["castellationHeight"] * MM_TO_M

    external_width = internal_width + 2 * wall_thickness
    external_depth = internal_depth + 2 * wall_thickness
    half_width = external_width / 2
    half_depth = external_depth / 2
    half_internal_width = internal_width / 2
    half_internal_depth = internal_depth / 2
    shelf_top = wall_height - bee_space - lug_thickness
    spacing = box["frameSpacing"] * MM_TO_M
    half_tooth = castellation_thickness / 2

    if rebate_depth >= wall_thickness:
        raise ValueError("The rebate must be shallower than the box wall.")
    if shelf_top <= 0 or shelf_top >= wall_height:
        raise ValueError("The frame rest must sit inside the box wall.")
    if box["frameCount"] < 1:
        raise ValueError("The box needs at least one frame.")
    if box["frameCount"] * spacing > internal_width + 1e-9:
        raise ValueError("The frames do not fit across the box width.")
    if castellation_thickness >= spacing:
        raise ValueError("The castellation teeth must be narrower than the frame spacing.")
    if half_tooth >= half_internal_width:
        raise ValueError("The castellation teeth do not fit inside the box width.")

    inner_front = -half_depth + wall_thickness
    inner_back = half_depth - wall_thickness
    front_notch_outer = inner_front - rebate_depth
    back_notch_outer = inner_back + rebate_depth

    parts = [
        add_boxes(
            f"{root_name}_WallFront",
            [
                (
                    (-half_width, -half_depth, 0.0),
                    (half_width, inner_front, shelf_top),
                ),
                (
                    (-half_width, -half_depth, shelf_top),
                    (half_width, front_notch_outer, wall_height),
                ),
            ],
            wood,
        ),
        add_boxes(
            f"{root_name}_WallBack",
            [
                (
                    (-half_width, inner_back, 0.0),
                    (half_width, half_depth, shelf_top),
                ),
                (
                    (-half_width, back_notch_outer, shelf_top),
                    (half_width, half_depth, wall_height),
                ),
            ],
            wood,
        ),
        # The upper side walls reach into the rebate zone so the four top
        # corners stay closed; below the shelf they stop at the interior.
        add_boxes(
            f"{root_name}_WallLeft",
            [
                (
                    (-half_width, -half_internal_depth, 0.0),
                    (-half_width + wall_thickness, half_internal_depth, shelf_top),
                ),
                (
                    (-half_width, front_notch_outer, shelf_top),
                    (-half_width + wall_thickness, back_notch_outer, wall_height),
                ),
            ],
            wood,
        ),
        add_boxes(
            f"{root_name}_WallRight",
            [
                (
                    (half_width - wall_thickness, -half_internal_depth, 0.0),
                    (half_width, half_internal_depth, shelf_top),
                ),
                (
                    (half_width - wall_thickness, front_notch_outer, shelf_top),
                    (half_width, back_notch_outer, wall_height),
                ),
            ],
            wood,
        ),
    ]

    centres = frame_centres(box)
    teeth = [centres[0] - spacing / 2]
    for index in range(len(centres) - 1):
        teeth.append((centres[index] + centres[index + 1]) / 2)
    teeth.append(centres[-1] + spacing / 2)

    front_teeth = []
    back_teeth = []
    for raw_centre in teeth:
        centre = max(
            -half_internal_width + half_tooth,
            min(half_internal_width - half_tooth, raw_centre),
        )
        front_teeth.append(
            (
                (centre - half_tooth, front_notch_outer, shelf_top),
                (centre + half_tooth, inner_front, shelf_top + castellation_height),
            )
        )
        back_teeth.append(
            (
                (centre - half_tooth, inner_back, shelf_top),
                (centre + half_tooth, back_notch_outer, shelf_top + castellation_height),
            )
        )

    parts.append(add_boxes(f"{root_name}_CastellationsFront", front_teeth, metal))
    parts.append(add_boxes(f"{root_name}_CastellationsBack", back_teeth, metal))

    root = make_root(root_name)
    parent_parts(root, parts)
    return root, parts


def build_brood_box(box, frame, rest):
    return build_box("BroodBox", box, frame, rest)


def build_super_box(box, frame, rest):
    return build_box("SuperBox", box, frame, rest)


def build_frame(root_name, frame, box):
    """Build one empty frame in the cold-way orientation.

    The top bar runs front to back (Blender Y, exported to Z), so the frame
    slots into the box side by side across its width. The top bar ends are
    thinned into lugs that rest on the rebates.
    """
    material = make_wood_material()

    frame_width = box["frameWidth"] * MM_TO_M
    frame_height = box["frameHeight"] * MM_TO_M
    top_bar_length = box["topBarLength"] * MM_TO_M

    top_bar_thickness = frame["topBarThickness"] * MM_TO_M
    top_bar_depth = frame["topBarDepth"] * MM_TO_M
    lug_length = frame["lugLength"] * MM_TO_M
    lug_thickness = frame["lugThickness"] * MM_TO_M
    side_bar_thickness = frame["sideBarThickness"] * MM_TO_M
    side_bar_depth = frame["sideBarDepth"] * MM_TO_M
    bottom_bar_thickness = frame["bottomBarThickness"] * MM_TO_M
    bottom_bar_depth = frame["bottomBarDepth"] * MM_TO_M

    if abs((frame_width / 2 + lug_length) - top_bar_length / 2) > 1e-9:
        raise ValueError("topBarLength must equal frameWidth + 2 * lugLength.")
    if lug_thickness >= top_bar_thickness:
        raise ValueError("The lug must be thinner than the top bar.")

    half_frame_width = frame_width / 2
    half_top_bar_length = top_bar_length / 2
    half_top_bar_depth = top_bar_depth / 2
    half_side_bar_depth = side_bar_depth / 2
    half_bottom_bar_depth = bottom_bar_depth / 2
    top_bar_bottom = frame_height - top_bar_thickness
    lug_bottom = frame_height - lug_thickness
    side_bar_right = half_frame_width - side_bar_thickness

    parts = [
        add_boxes(
            f"{root_name}_TopBar",
            [
                (
                    (-half_top_bar_depth, -half_frame_width, top_bar_bottom),
                    (half_top_bar_depth, half_frame_width, frame_height),
                ),
                (
                    (-half_top_bar_depth, -half_top_bar_length, lug_bottom),
                    (half_top_bar_depth, -half_frame_width, frame_height),
                ),
                (
                    (-half_top_bar_depth, half_frame_width, lug_bottom),
                    (half_top_bar_depth, half_top_bar_length, frame_height),
                ),
            ],
            material,
        ),
        add_box(
            f"{root_name}_SideBarLeft",
            (-half_side_bar_depth, -half_frame_width, bottom_bar_thickness),
            (half_side_bar_depth, -side_bar_right, top_bar_bottom),
            material,
        ),
        add_box(
            f"{root_name}_SideBarRight",
            (-half_side_bar_depth, side_bar_right, bottom_bar_thickness),
            (half_side_bar_depth, half_frame_width, top_bar_bottom),
            material,
        ),
        add_box(
            f"{root_name}_BottomBar",
            (-half_bottom_bar_depth, -half_frame_width, 0.0),
            (half_bottom_bar_depth, half_frame_width, bottom_bar_thickness),
            material,
        ),
    ]

    root = make_root(root_name)
    parent_parts(root, parts)
    return root, parts


def build_brood_frame(frame, box):
    return build_frame("BroodFrame", frame, box)


def build_super_frame(frame, box):
    return build_frame("SuperFrame", frame, box)


def build_bottom_board(board, reducer):
    wood = make_wood_material()
    screen = make_screen_material()

    length = board["length"] * MM_TO_M
    width = board["width"] * MM_TO_M
    height = board["height"] * MM_TO_M
    rim_width = board["rimWidth"] * MM_TO_M
    screen_thickness = board["screenThickness"] * MM_TO_M
    tray_length = board["trayLength"] * MM_TO_M
    tray_height = board["trayHeight"] * MM_TO_M
    entrance_width = reducer["width"] * MM_TO_M
    entrance_height = reducer["height"] * MM_TO_M

    if entrance_width >= length:
        raise ValueError("The entrance must be narrower than the bottom board.")
    if entrance_height >= height:
        raise ValueError("The entrance must be shorter than the bottom board rim.")
    if tray_height >= height:
        raise ValueError("The tray slot must be lower than the bottom board rim.")
    if tray_length > length:
        raise ValueError("The tray must fit through the bottom board.")

    half_length = length / 2
    half_width = width / 2
    half_tray_length = tray_length / 2
    inner_half_length = half_length - rim_width
    inner_half_width = half_width - rim_width
    half_entrance_width = entrance_width / 2
    entrance_bottom = height - entrance_height
    screen_bottom = entrance_bottom - screen_thickness
    front_rim_back = -half_width + rim_width

    if tray_height > screen_bottom:
        raise ValueError("The tray slot must end at or below the screen.")
    if tray_length > 2 * inner_half_length:
        raise ValueError("The tray must fit between the bottom board side rims.")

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
        add_boxes(
            "BottomBoard_RimBack",
            [
                (
                    (-half_length, half_width - rim_width, tray_height),
                    (half_length, half_width, height),
                ),
                (
                    (-half_length, half_width - rim_width, 0.0),
                    (-half_tray_length, half_width, tray_height),
                ),
                (
                    (half_tray_length, half_width - rim_width, 0.0),
                    (half_length, half_width, tray_height),
                ),
            ],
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


def build_queen_excluder(excluder):
    wood = make_wood_material()
    metal = make_metal_material()

    length = excluder["length"] * MM_TO_M
    width = excluder["width"] * MM_TO_M
    thickness = excluder["thickness"] * MM_TO_M
    rim_width = excluder["rimWidth"] * MM_TO_M
    bar_width = excluder["barWidth"] * MM_TO_M
    bar_count = excluder["barCount"]

    usable_width = width - 2 * rim_width
    if usable_width <= 0:
        raise ValueError("The queen excluder rim must be narrower than the board.")
    if bar_count <= 0:
        raise ValueError("The queen excluder needs at least one bar.")

    bar_spacing = usable_width / bar_count
    if bar_width >= bar_spacing:
        raise ValueError("The queen excluder bars must not touch each other.")

    half_length = length / 2
    half_width = width / 2

    bars = []
    for index in range(bar_count):
        centre = -usable_width / 2 + bar_spacing * (index + 0.5)
        bars.append(
            (
                (-half_length + rim_width, centre - bar_width / 2, 0.0),
                (half_length - rim_width, centre + bar_width / 2, thickness),
            )
        )

    parts = [
        add_boxes(
            "QueenExcluder_Rim",
            [
                (
                    (-half_length, -half_width, 0.0),
                    (half_length, -half_width + rim_width, thickness),
                ),
                (
                    (-half_length, half_width - rim_width, 0.0),
                    (half_length, half_width, thickness),
                ),
                (
                    (-half_length, -half_width + rim_width, 0.0),
                    (-half_length + rim_width, half_width - rim_width, thickness),
                ),
                (
                    (half_length - rim_width, -half_width + rim_width, 0.0),
                    (half_length, half_width - rim_width, thickness),
                ),
            ],
            wood,
        ),
        add_boxes("QueenExcluder_Bars", bars, metal),
    ]

    root = make_root("QueenExcluder")
    parent_parts(root, parts)
    return root, parts


def build_inner_cover(cover):
    material = make_wood_material()

    length = cover["length"] * MM_TO_M
    width = cover["width"] * MM_TO_M
    thickness = cover["thickness"] * MM_TO_M
    hole_size = cover["holeSize"] * MM_TO_M

    half_length = length / 2
    half_width = width / 2
    half_hole = hole_size / 2

    if hole_size <= 0 or hole_size >= min(length, width):
        raise ValueError("The inner cover hole must fit inside the board.")

    parts = [
        add_boxes(
            "InnerCover_Board",
            [
                (
                    (-half_length, -half_width, 0.0),
                    (half_length, -half_hole, thickness),
                ),
                (
                    (-half_length, half_hole, 0.0),
                    (half_length, half_width, thickness),
                ),
                (
                    (-half_length, -half_hole, 0.0),
                    (-half_hole, half_hole, thickness),
                ),
                (
                    (half_hole, -half_hole, 0.0),
                    (half_length, half_hole, thickness),
                ),
            ],
            material,
        )
    ]

    root = make_root("InnerCover")
    parent_parts(root, parts)
    return root, parts


def build_roof(roof):
    material = make_metal_material()

    length = roof["length"] * MM_TO_M
    width = roof["width"] * MM_TO_M
    height = roof["height"] * MM_TO_M
    sheet_thickness = roof["sheetThickness"] * MM_TO_M

    if sheet_thickness <= 0 or sheet_thickness >= height:
        raise ValueError("The roof sheet must be thinner than the roof height.")

    half_length = length / 2
    half_width = width / 2
    skirt_top = height - sheet_thickness

    parts = [
        add_box(
            "Roof_Top",
            (-half_length, -half_width, skirt_top),
            (half_length, half_width, height),
            material,
        ),
        add_box(
            "Roof_SkirtFront",
            (-half_length, -half_width, 0.0),
            (half_length, -half_width + sheet_thickness, skirt_top),
            material,
        ),
        add_box(
            "Roof_SkirtBack",
            (-half_length, half_width - sheet_thickness, 0.0),
            (half_length, half_width, skirt_top),
            material,
        ),
        add_box(
            "Roof_SkirtLeft",
            (-half_length, -half_width + sheet_thickness, 0.0),
            (-half_length + sheet_thickness, half_width - sheet_thickness, skirt_top),
            material,
        ),
        add_box(
            "Roof_SkirtRight",
            (half_length - sheet_thickness, -half_width + sheet_thickness, 0.0),
            (half_length, half_width - sheet_thickness, skirt_top),
            material,
        ),
    ]

    root = make_root("Roof")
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
    brood_frame = dimensions["broodFrame"]
    board = dimensions["bottomBoard"]
    reducer = dimensions["entranceReducer"]
    rest = dimensions["frameRest"]

    super_box = dimensions["superBox"]
    super_frame = dimensions["superFrame"]

    generate_model(BROOD_BOX_FILE, build_brood_box, box, brood_frame, rest)
    generate_model(BROOD_FRAME_FILE, build_brood_frame, brood_frame, box)
    generate_model(BOTTOM_BOARD_FILE, build_bottom_board, board, reducer)
    generate_model(TRAY_FILE, build_tray, board)
    generate_model(LANDING_BOARD_FILE, build_landing_board, dimensions["landingBoard"])
    generate_model(ENTRANCE_REDUCER_FILE, build_entrance_reducer, reducer)
    generate_model(QUEEN_EXCLUDER_FILE, build_queen_excluder, dimensions["queenExcluder"])
    generate_model(SUPER_BOX_FILE, build_super_box, super_box, super_frame, rest)
    generate_model(SUPER_FRAME_FILE, build_super_frame, super_frame, super_box)
    generate_model(INNER_COVER_FILE, build_inner_cover, dimensions["innerCover"])
    generate_model(ROOF_FILE, build_roof, dimensions["roof"])


if __name__ == "__main__":
    main()
