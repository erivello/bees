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
  - ``SuperBox_WallFront``   wall at the front (+Z after the Y-up export)
  - ``SuperBox_WallBack``    wall at the back (-Z after the Y-up export)
  - ``SuperBox_WallLeft``    wall on the left (-X)
  - ``SuperBox_WallRight``   wall on the right (+X)

Super frame — ``public/models/super-frame.glb``:
  - ``SuperFrame``              root node of one empty super frame
  - ``SuperFrame_TopBar``       top bar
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
import shutil
import tempfile

import bpy
import numpy as np

MM_TO_M = 0.001

# Procedural texture settings. These are material parameters, not hive
# dimensions, so they live here rather than in shared/dimensions.json.
WOOD_TEXTURE_SIZE = 512
EDGE_TEXTURE_SIZE = 256
METAL_TEXTURE_SIZE = 256
TEXTURE_JPEG_QUALITY = 82
# Physical size of one texture tile, in metres. Box faces are mapped in world
# space so the grain keeps a consistent scale across every component.
UV_TILE_METRES = 0.35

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


def fft_noise(size, sigma_x, sigma_y, seed):
    """Tileable band-limited noise, normalised to 0..1.

    Low sigma values give fine detail; high values give broad blotches. The
    Gaussian filter in frequency space keeps the result periodic, so the
    texture can repeat without visible seams.
    """
    rng = np.random.default_rng(seed)
    white = rng.standard_normal((size, size))
    frequencies = np.fft.fftfreq(size)
    freq_y, freq_x = np.meshgrid(frequencies, frequencies, indexing="ij")
    response = np.exp(
        -2 * (np.pi**2) * ((sigma_x * freq_x) ** 2 + (sigma_y * freq_y) ** 2)
    )
    smooth = np.real(np.fft.ifft2(np.fft.fft2(white) * response))
    smooth -= smooth.min()
    peak = smooth.max()
    if peak > 0:
        smooth /= peak
    return smooth


def wood_color_array(size, seed):
    """Brown wood with visible grain, colour variation and worn dirty patches."""
    columns = np.linspace(0.0, 1.0, size, endpoint=False)[None, :]

    coarse = fft_noise(size, 18, 18, seed + 1)
    medium = fft_noise(size, 6, 6, seed + 2)
    fine = fft_noise(size, 1.5, 1.5, seed + 3)

    warp = (coarse - 0.5) * 0.9 + (medium - 0.5) * 0.35
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (columns * 9 + warp * 1.5))
    grain = 0.5 + 0.5 * np.sin(2 * np.pi * (columns * 30 + warp * 4))
    tone = np.clip(
        0.5 + (rings - 0.5) * 0.34 + (grain - 0.5) * 0.22 + (medium - 0.5) * 0.16,
        0.0,
        1.0,
    )

    dark = np.array([0.42, 0.28, 0.15])
    light = np.array([0.69, 0.50, 0.29])
    colour = dark + (light - dark) * tone[..., None]

    dirt = np.clip((fft_noise(size, 28, 28, seed + 4) - 0.60) * 2.2, 0.0, 1.0)
    colour *= (1.0 - 0.16 * dirt)[..., None]
    colour *= (0.97 + 0.03 * fine)[..., None]
    return np.clip(colour, 0.0, 1.0)


def edge_color_array(size, seed):
    """Wood covered with pale wax and dark reddish-brown propolis traces."""
    colour = wood_color_array(size, seed)
    columns = np.linspace(0.0, 1.0, size, endpoint=False)[None, :]
    rows = np.linspace(0.0, 1.0, size, endpoint=False)[:, None]

    near_rows = np.clip(1.0 - np.minimum(rows, 1.0 - rows) / 0.22, 0.0, 1.0)
    near_columns = np.clip(1.0 - np.minimum(columns, 1.0 - columns) / 0.12, 0.0, 1.0)
    near_edge = np.maximum(near_rows, near_columns)

    wax_noise = fft_noise(size, 12, 12, seed + 10)
    wax = np.clip((wax_noise - 0.40) * 1.6, 0.0, 1.0) * (0.05 + 0.95 * near_edge)
    wax_colour = np.array([0.88, 0.80, 0.50])
    colour = colour * (1.0 - wax[..., None]) + wax_colour * wax[..., None]

    propolis_noise = fft_noise(size, 7, 7, seed + 11)
    propolis = np.clip((propolis_noise - 0.52) * 3.2, 0.0, 1.0)
    propolis *= 0.08 + 0.92 * near_edge
    propolis_colour = np.array([0.20, 0.06, 0.02])
    colour = colour * (1.0 - propolis[..., None]) + propolis_colour * propolis[..., None]
    return np.clip(colour, 0.0, 1.0)


def metal_color_array(size, seed):
    """Galvanised sheet metal: a soft mottled grey with fine grain."""
    blotches = fft_noise(size, 16, 16, seed + 20)
    grain = fft_noise(size, 1.2, 1.2, seed + 21)

    base = np.array([0.72, 0.73, 0.75])
    colour = base * (0.94 + 0.06 * blotches)[..., None]
    colour += (grain - 0.5)[..., None] * 0.02
    return np.clip(colour, 0.0, 1.0)


def save_texture(directory, name, colour):
    size = colour.shape[0]
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[..., :3] = colour
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.file_format = "JPEG"

    path = os.path.join(directory, f"{name}.jpg")
    image.filepath_raw = path
    # Do not touch image.colorspace_settings before saving: in Blender it
    # resets a generated image buffer. The loaded texture is marked sRGB.
    image.save()
    bpy.data.images.remove(image)
    return path


def generate_textures():
    """Build the shared JPEG textures once and return their file paths."""
    directory = tempfile.mkdtemp(prefix="bees-textures-")
    paths = {
        "wood": save_texture(
            directory, "hive-wood", wood_color_array(WOOD_TEXTURE_SIZE, seed=9)
        ),
        "edge": save_texture(
            directory, "hive-wax-propolis", edge_color_array(EDGE_TEXTURE_SIZE, seed=21)
        ),
        "metal": save_texture(
            directory, "hive-metal", metal_color_array(METAL_TEXTURE_SIZE, seed=33)
        ),
    }
    return directory, paths


def load_texture(path):
    image = bpy.data.images.load(path, check_existing=False)
    image.colorspace_settings.name = "sRGB"
    return image


UNIT_FACE_UVS = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]


def box_face_uvs(minimum, maximum, faces):
    """Planar world-space UVs per box face, so the grain scale stays constant."""
    min_x, min_y, min_z = minimum
    max_x, max_y, max_z = maximum
    corners = [
        (min_x, min_y, min_z),
        (max_x, min_y, min_z),
        (max_x, max_y, min_z),
        (min_x, max_y, min_z),
        (min_x, min_y, max_z),
        (max_x, min_y, max_z),
        (max_x, max_y, max_z),
        (min_x, max_y, max_z),
    ]

    uvs = []
    for face in faces:
        points = [corners[index] for index in face]
        edge_a = np.subtract(points[1], points[0])
        edge_b = np.subtract(points[2], points[0])
        normal = np.cross(edge_a, edge_b)
        dominant = int(np.argmax(np.abs(normal)))

        if dominant == 2:
            axes = (0, 1)
        elif dominant == 0:
            axes = (1, 2)
        else:
            axes = (0, 2)

        uvs.append(
            [
                (point[axes[0]] / UV_TILE_METRES, point[axes[1]] / UV_TILE_METRES)
                for point in points
            ]
        )
    return uvs


LOCAL_FACES = [
    (0, 1, 2, 3),
    (4, 5, 6, 7),
    (0, 1, 5, 4),
    (1, 2, 6, 5),
    (2, 3, 7, 6),
    (3, 0, 4, 7),
]

# LOCAL_FACES[1] is the top face (maximum Z), which gets the wax/propolis edge
# material when one is supplied.
TOP_FACE_INDEX = 1
EDGE_MATERIAL_INDEX = 1


def add_boxes(
    name,
    boxes,
    material,
    top_material=None,
    unit_uvs=False,
    unit_top_uvs=False,
):
    vertices = []
    faces = []
    uvs = []
    material_indices = []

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
        world_uvs = box_face_uvs(minimum, maximum, LOCAL_FACES)
        for index, face_uvs in enumerate(world_uvs):
            is_edge = index == TOP_FACE_INDEX and top_material is not None
            if unit_uvs or (unit_top_uvs and is_edge):
                uvs.extend(UNIT_FACE_UVS)
            else:
                uvs.extend(face_uvs)
        material_indices.extend(
            EDGE_MATERIAL_INDEX if index == TOP_FACE_INDEX and top_material else 0
            for index in range(len(LOCAL_FACES))
        )

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for loop, uv in zip(uv_layer.data, uvs):
        loop.uv = uv

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    if top_material is not None:
        obj.data.materials.append(top_material)
        for polygon, index in zip(mesh.polygons, material_indices):
            polygon.material_index = index

    bpy.context.collection.objects.link(obj)
    return obj


def add_box(
    name,
    minimum,
    maximum,
    material,
    top_material=None,
    unit_uvs=False,
    unit_top_uvs=False,
):
    return add_boxes(
        name,
        [(minimum, maximum)],
        material,
        top_material,
        unit_uvs=unit_uvs,
        unit_top_uvs=unit_top_uvs,
    )


def make_material(name, base_color, roughness, metallic=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled is not None:
        principled.inputs["Base Color"].default_value = (*base_color, 1.0)
        principled.inputs["Roughness"].default_value = roughness
        principled.inputs["Metallic"].default_value = metallic
    return material


def make_textured_material(name, texture_key, roughness, metallic=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = nodes.get("Principled BSDF")
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = load_texture(TEXTURE_PATHS[texture_key])
    texture.interpolation = "Linear"
    texture.extension = "REPEAT"

    if principled is not None:
        principled.inputs["Roughness"].default_value = roughness
        principled.inputs["Metallic"].default_value = metallic
        links.new(texture.outputs["Color"], principled.inputs["Base Color"])
    return material


def make_wood_material():
    return make_textured_material("HiveWood", "wood", 0.78)


def make_edge_material():
    return make_textured_material("HiveWaxPropolis", "edge", 0.72)


def make_screen_material():
    return make_material("HiveScreen", (0.32, 0.33, 0.34), 0.55, metallic=0.30)


def make_metal_material():
    return make_textured_material("HiveMetal", "metal", 0.62, metallic=0.15)


TEXTURE_PATHS = {}


def make_root(name):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    return root


def parent_parts(root, parts):
    for part in parts:
        part.parent = root


def build_box(root_name, box):
    material = make_wood_material()
    edge = make_edge_material()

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
            f"{root_name}_WallFront",
            (-half_length, -half_width, 0.0),
            (half_length, -half_width + wall_thickness, wall_top),
            material,
            edge,
            unit_top_uvs=True,
        ),
        add_box(
            f"{root_name}_WallBack",
            (-half_length, half_width - wall_thickness, 0.0),
            (half_length, half_width, wall_top),
            material,
            edge,
            unit_top_uvs=True,
        ),
        add_box(
            f"{root_name}_WallLeft",
            (-half_length, -half_internal_width, 0.0),
            (-half_length + wall_thickness, half_internal_width, wall_top),
            material,
            edge,
            unit_top_uvs=True,
        ),
        add_box(
            f"{root_name}_WallRight",
            (half_length - wall_thickness, -half_internal_width, 0.0),
            (half_length, half_internal_width, wall_top),
            material,
            edge,
            unit_top_uvs=True,
        ),
    ]

    root = make_root(root_name)
    parent_parts(root, parts)
    return root, parts


def build_brood_box(box):
    return build_box("BroodBox", box)


def build_super_box(box):
    return build_box("SuperBox", box)


def build_frame(root_name, frame, box):
    material = make_wood_material()
    top_bar_material = make_edge_material()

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
            f"{root_name}_TopBar",
            (-half_top_bar_length, -half_top_bar_depth, top_bar_bottom),
            (half_top_bar_length, half_top_bar_depth, frame_height),
            top_bar_material,
            unit_uvs=True,
        ),
        add_box(
            f"{root_name}_SideBarLeft",
            (-half_frame_width, -half_side_bar_depth, bottom_bar_thickness),
            (-side_bar_right, half_side_bar_depth, top_bar_bottom),
            material,
        ),
        add_box(
            f"{root_name}_SideBarRight",
            (side_bar_right, -half_side_bar_depth, bottom_bar_thickness),
            (half_frame_width, half_side_bar_depth, top_bar_bottom),
            material,
        ),
        add_box(
            f"{root_name}_BottomBar",
            (-half_frame_width, -half_bottom_bar_depth, 0.0),
            (half_frame_width, half_bottom_bar_depth, bottom_bar_thickness),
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
    edge = make_edge_material()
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
            edge,
            unit_top_uvs=True,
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
            edge,
            unit_top_uvs=True,
        ),
        add_box(
            "BottomBoard_RimLeft",
            (-half_length, -inner_half_width, 0.0),
            (-inner_half_length, inner_half_width, height),
            wood,
            edge,
            unit_top_uvs=True,
        ),
        add_box(
            "BottomBoard_RimRight",
            (inner_half_length, -inner_half_width, 0.0),
            (half_length, inner_half_width, height),
            wood,
            edge,
            unit_top_uvs=True,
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
    edge = make_edge_material()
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
            edge,
            unit_top_uvs=True,
        ),
        add_boxes("QueenExcluder_Bars", bars, metal),
    ]

    root = make_root("QueenExcluder")
    parent_parts(root, parts)
    return root, parts


def build_inner_cover(cover):
    material = make_wood_material()
    edge = make_edge_material()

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
            edge,
            unit_top_uvs=True,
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
        export_image_format="JPEG",
        export_image_quality=TEXTURE_JPEG_QUALITY,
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

    global TEXTURE_PATHS
    texture_directory, TEXTURE_PATHS = generate_textures()

    box = dimensions["broodBox"]
    board = dimensions["bottomBoard"]
    reducer = dimensions["entranceReducer"]

    super_box = dimensions["superBox"]

    generate_model(BROOD_BOX_FILE, build_brood_box, box)
    generate_model(BROOD_FRAME_FILE, build_brood_frame, dimensions["broodFrame"], box)
    generate_model(BOTTOM_BOARD_FILE, build_bottom_board, board, reducer)
    generate_model(TRAY_FILE, build_tray, board)
    generate_model(LANDING_BOARD_FILE, build_landing_board, dimensions["landingBoard"])
    generate_model(ENTRANCE_REDUCER_FILE, build_entrance_reducer, reducer)
    generate_model(QUEEN_EXCLUDER_FILE, build_queen_excluder, dimensions["queenExcluder"])
    generate_model(SUPER_BOX_FILE, build_super_box, super_box)
    generate_model(SUPER_FRAME_FILE, build_super_frame, dimensions["superFrame"], super_box)
    generate_model(INNER_COVER_FILE, build_inner_cover, dimensions["innerCover"])
    generate_model(ROOF_FILE, build_roof, dimensions["roof"])

    shutil.rmtree(texture_directory, ignore_errors=True)


if __name__ == "__main__":
    main()
