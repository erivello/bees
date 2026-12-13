"""Generate the Bees 3D models from the shared Dadant-Blatt measurements.

Run headless with:

    npm run models

The script reads ``shared/dimensions.json`` (millimetres) and writes GLBs to
``public/models/``. Units are converted to metres and the exporter keeps Y up,
as required by ADR-0002.

The script also generates the materials: full PBR texture sets for wood,
wax/propolis and galvanised metal are baked from procedural numpy fields into
base colour, normal, roughness, ambient-occlusion and (for metal) metalness
maps. Every set is written at 1K for the High tier and 512 for the lower tiers,
encoded to KTX2 with the external ``basisu`` encoder and loaded by the app with
``KTX2Loader``. No GLB or texture is edited by hand. Grain, wear, wax and
propolis are material parameters, not hive dimensions, so they live here rather
than in ``shared/dimensions.json``.

GLB node contract (the TypeScript code looks these names up):

Brood box — ``public/models/brood-box.glb``:
  - ``BroodBox``             root node of the open brood box
  - ``BroodBox_WallFront``   front wall (+Z), with the top-bar rebate
  - ``BroodBox_WallBack``    back wall (-Z), with the top-bar rebate
  - ``BroodBox_WallLeft``    wall on the left (-X)
  - ``BroodBox_WallRight``   wall on the right (+X)
  - ``BroodBox_CastellationsFront`` notched metal spacer on the front rebate
  - ``BroodBox_CastellationsBack``  notched metal spacer on the back rebate
  - ``BroodBox_HandleLeft``     metal folding handle on the left long side
  - ``BroodBox_HandleRight``    metal folding handle on the right long side
  - ``BroodBox_CornerClips``    metal migratory clips at the four corners
  - ``BroodBox_Canopy``         bent galvanised sheet high on the front wall
  - ``BroodBox_CanopyBatten``   wooden batten under the canopy, on the front wall
  - ``BroodBox_PorchLeft``      wooden porch side panel under the canopy (-X),
                                down to the base of the bottom board
  - ``BroodBox_PorchRight``     wooden porch side panel under the canopy (+X)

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
  - ``BottomBoard_RimRight``   right rim
  - ``BottomBoard_Screen``    varroa screen
  - ``BottomBoard_CornerClips`` metal migratory clips at the four corners
  - ``BottomBoard_RunnerLeft``  wooden runner under the left side, raising the hive
  - ``BottomBoard_RunnerRight`` wooden runner under the right side

Removable tray — ``public/models/tray.glb``:
  - ``Tray``       root node of the galvanised sheet-metal tray
  - ``Tray_Base``  bent sheet body with its folded rims

Landing board — ``public/models/landing-board.glb``:
  - ``LandingBoard``       root node of the landing board
  - ``LandingBoard_Board`` board mesh

Entrance reducer — ``public/models/entrance-reducer.glb``:
  - ``EntranceReducer``        root node of the galvanised comb strip
  - ``EntranceReducer_Left``   left half of the comb, with its slots
  - ``EntranceReducer_Right``  right half of the comb, with its slots

Queen excluder — ``public/models/queen-excluder.glb``:
  - ``QueenExcluder``         root node of the frameless bar queen excluder
  - ``QueenExcluder_Straps``  flat cross straps across the box width
  - ``QueenExcluder_Wires``   round wires running front to back on the straps

Super box — ``public/models/super-box.glb``:
  - ``SuperBox``             root node of the open super
  - ``SuperBox_WallFront``   front wall (+Z), with the top-bar rebate
  - ``SuperBox_WallBack``    back wall (-Z), with the top-bar rebate
  - ``SuperBox_WallLeft``    wall on the left (-X)
  - ``SuperBox_WallRight``   wall on the right (+X)
  - ``SuperBox_CastellationsFront`` notched metal spacer on the front rebate
  - ``SuperBox_CastellationsBack``  notched metal spacer on the back rebate
  - ``SuperBox_HandHoldLeft``   hand-hold recess liner on the left long side
  - ``SuperBox_HandHoldRight``  hand-hold recess liner on the right long side
  - ``SuperBox_CornerClips``    metal migratory clips at the four corners

Super frame — ``public/models/super-frame.glb``:
  - ``SuperFrame``              root node of one empty super frame
  - ``SuperFrame_TopBar``       top bar with its two thinned lugs
  - ``SuperFrame_SideBarLeft``  left side bar
  - ``SuperFrame_SideBarRight`` right side bar
  - ``SuperFrame_BottomBar``    bottom bar

Inner cover — ``public/models/inner-cover.glb``:
  - ``InnerCover``        root node of the 75 mm tray inner cover
  - ``InnerCover_Rim``    wooden rim of the tray
  - ``InnerCover_Board``  base board with the round central feeder hole

Roof — ``public/models/roof.glb``:
  - ``Roof``              root node of the metal roof
  - ``Roof_Top``          metal top sheet
  - ``Roof_SkirtFront``   front skirt (+Z after the Y-up export)
  - ``Roof_SkirtBack``    back skirt (-Z after the Y-up export)
  - ``Roof_SkirtLeft``    left skirt (-X)
  - ``Roof_SkirtRight``   right skirt (+X)
  - ``Roof_Hem``          inward hem folded along the bottom of the skirts
  - ``Roof_CornerFolds``  folded metal overlaps at the four corners
  - ``Roof_Frame``        wooden frame visible from below

Frame rack — ``public/models/frame-rack.glb``:
  - ``FrameRack``         root node of the wooden frame rack
  - ``FrameRack_Rails``   two rails that carry the frame top-bar lugs
  - ``FrameRack_Legs``    four legs raising the rails off the ground
  - ``FrameRack_Braces``  cross braces joining the legs at each end

Worker bee — ``public/models/worker-bee.glb``:
  - ``WorkerBee``           root node, feet on the comb at the origin
  - ``WorkerBee_Abdomen``   banded abdomen
  - ``WorkerBee_Thorax``    thorax
  - ``WorkerBee_Head``      head with its two compound eyes
  - ``WorkerBee_Wings``     folded fore and hind wings
  - ``WorkerBee_Legs``      six legs
  - ``WorkerBee_Antennae``  two antennae

Keep these names stable: the app loads the model by file and looks up the root
node by name.
"""

import json
import math
import os
import shutil
import struct
import subprocess
import tempfile
import zlib

import bmesh
import bpy
import numpy as np

MM_TO_M = 0.001
# Small inset that keeps inset metal parts from z-fighting with the wood they
# sit in. It is a modelling tolerance, not a hive dimension.
HARDWARE_INSET_METRES = 0.0002

# Procedural texture settings. These are material parameters, not hive
# dimensions, so they live here rather than in shared/dimensions.json.
TEXTURE_BASE_RESOLUTION = 1024
# Maps are baked at the base resolution and box-filtered down to each tier.
TEXTURE_RESOLUTIONS = (1024, 512)
TEXTURE_DIRECTORY = os.path.join("public", "models", "textures")
TEXTURE_MANIFEST = os.path.join("shared", "textures.json")
TEXTURE_SET_SEEDS = {
    "hive-wood": 9,
    "hive-wax-propolis": 21,
    "hive-metal": 33,
    "hive-paint": 45,
}
# Warm yellow of the painted outer faces, read from the reference photo the
# user chose (SPEC 3.3). It is an sRGB base colour, like the other sets.
PAINT_COLOUR = (0.92, 0.65, 0.04)
# Basis Universal encoder used for the KTX2 step. Override with BASISU=/path.
BASISU_ENCODER = os.environ.get("BASISU", "basisu")
BASISU_QUALITY = "180"
BASISU_EFFORT = "2"
# Physical size of one wood-grain tile, in metres. Wood faces are mapped in
# world space so the grain keeps a consistent scale across every component.
UV_TILE_METRES = 0.35
# Wax/propolis repeats along the length of an edge, while the width is mapped
# once so the deposits stay on the long edges of strips and top bars.
EDGE_TILE_METRES = 0.25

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
FRAME_RACK_FILE = "frame-rack.glb"
WORKER_BEE_FILE = "worker-bee.glb"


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


def knot_field(size, count, seed):
    """Sparse knots: tileable elliptical bumps, stretched along the grain.

    Returns (core, halo): core is the dark knot itself, halo is a wider ring
    used to bend the grain around it.
    """
    rng = np.random.default_rng(seed)
    rows = np.arange(size)[:, None]
    columns = np.arange(size)[None, :]
    core = np.zeros((size, size))
    halo = np.zeros((size, size))
    first_row, first_column = rng.uniform(0, size, 2)
    for index in range(count):
        # Spread the knots evenly across the tile so they never cluster.
        shift = index / count
        centre_row = (
            first_row + shift * size * 0.5 + rng.uniform(-0.1, 0.1) * size
        ) % size
        centre_column = (first_column + shift * size) % size
        radius = rng.uniform(0.024, 0.034) * size
        # Wrap-around distances keep the texture seamless when it repeats.
        d_row = np.abs(rows - centre_row)
        d_row = np.minimum(d_row, size - d_row) / (radius * 2.2)
        d_column = np.abs(columns - centre_column)
        d_column = np.minimum(d_column, size - d_column) / radius
        distance = d_row**2 + d_column**2
        core = np.maximum(core, np.exp(-distance * 1.6))
        halo = np.maximum(halo, np.exp(-distance * 0.35))
    return core, halo


def wood_color_array(size, seed):
    """Sawn fir: pale, fine straight grain, a few knots and light wear.

    Grain lines run along the rows (V axis), which face_uvs maps to the
    length of each board.
    """
    columns = np.linspace(0.0, 1.0, size, endpoint=False)[None, :]

    broad = fft_noise(size, 42, 42, seed + 1)
    medium = fft_noise(size, 13, 13, seed + 2)
    fine = fft_noise(size, 2.0, 2.0, seed + 3)
    knots, knot_halo = knot_field(size, 2, seed + 5)

    # Broad warp makes the ring spacing irregular, as in sawn boards.
    warp = (medium - 0.5) * 0.20 + (broad - 0.5) * 0.25 + knot_halo * 0.12
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (columns * 13 + warp))
    grain = 0.5 + 0.5 * np.sin(2 * np.pi * (columns * 90 + warp * 3.0))
    tone = np.clip(0.5 + (rings - 0.5) * 0.34 + (grain - 0.5) * 0.05, 0.0, 1.0)

    # Earlywood is pale cream, latewood a warmer straw: fir or spruce.
    latewood = np.array([0.76, 0.60, 0.39])
    earlywood = np.array([0.90, 0.79, 0.60])
    colour = latewood + (earlywood - latewood) * tone[..., None]

    lines = (0.5 + 0.5 * np.sin(2 * np.pi * (columns * 13 + warp))) ** 10
    colour *= (1.0 - 0.10 * lines)[..., None]

    knot_colour = np.array([0.62, 0.42, 0.22])
    knot_ring = np.clip(knot_halo - knots, 0.0, 1.0) * 0.08
    colour *= (1.0 - knot_ring)[..., None]
    knots = knots * 0.85
    colour = colour * (1.0 - knots[..., None]) + knot_colour * knots[..., None]

    # Light weathering only: a faint grey-brown cast, no dark blotches.
    weather = np.clip((broad - 0.5) * 1.4, 0.0, 1.0)
    grey = colour.mean(axis=-1, keepdims=True)
    colour = colour * (1.0 - 0.10 * weather[..., None]) + grey * 0.92 * (
        0.10 * weather[..., None]
    )
    colour *= (0.97 + 0.03 * fine)[..., None]
    return np.clip(colour, 0.0, 1.0)


def edge_color_array(size, seed):
    """Fir with thin wax and propolis deposits along the long edges.

    U runs across the strip (0 and 1 are its long edges), V along it. Deposits
    stay in a narrow, broken band at each edge, so wide faces such as the inner
    cover stay mostly clean wood.
    """
    colour = wood_color_array(size, seed)
    columns = np.linspace(0.0, 1.0, size, endpoint=False)[None, :]
    from_edge = np.minimum(columns, 1.0 - columns)

    band = np.clip(1.0 - from_edge / 0.10, 0.0, 1.0)
    rim = np.clip(1.0 - from_edge / 0.04, 0.0, 1.0)

    wax_noise = fft_noise(size, 9, 4, seed + 10)
    wax = band * np.clip((wax_noise - 0.45) * 2.0, 0.0, 1.0) * 0.55
    wax_colour = np.array([0.93, 0.85, 0.55])
    colour = colour * (1.0 - wax[..., None]) + wax_colour * wax[..., None]

    propolis_noise = fft_noise(size, 14, 5, seed + 11)
    propolis = np.clip(
        rim * np.clip((propolis_noise - 0.35) * 2.2, 0.0, 1.0) * 0.85
        + band * np.clip((propolis_noise - 0.62) * 3.0, 0.0, 1.0) * 0.6,
        0.0,
        1.0,
    )
    propolis_colour = np.array([0.42, 0.20, 0.07])
    colour = (
        colour * (1.0 - propolis[..., None])
        + propolis_colour * propolis[..., None]
    )
    return np.clip(colour, 0.0, 1.0)


def metal_color_array(size, seed):
    """Galvanised sheet metal: mottled grey with a faint brushed grain."""
    blotches = fft_noise(size, 16, 16, seed + 20)
    brushed = fft_noise(size, 1.0, 18.0, seed + 21)
    grain = fft_noise(size, 1.2, 1.2, seed + 22)

    base = np.array([0.64, 0.65, 0.67])
    colour = base * (0.93 + 0.07 * blotches)[..., None]
    colour += (brushed - 0.5)[..., None] * 0.035
    colour += (grain - 0.5)[..., None] * 0.015
    return np.clip(colour, 0.0, 1.0)


def tileable_blur(field, sigma):
    """Low-pass a tileable field with a Gaussian in frequency space."""
    size = field.shape[0]
    frequencies = np.fft.fftfreq(size)
    freq_y, freq_x = np.meshgrid(frequencies, frequencies, indexing="ij")
    response = np.exp(-2 * (np.pi**2) * (sigma**2) * (freq_x**2 + freq_y**2))
    return np.real(np.fft.ifft2(np.fft.fft2(field) * response))


def normal_map_from_height(height, strength):
    """Tangent-space normal map from a tileable height field, in 0..1."""
    slope_u = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5
    slope_v = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5
    normal_u = -slope_u * strength
    normal_v = -slope_v * strength
    normal_w = np.ones_like(height)
    length = np.sqrt(normal_u**2 + normal_v**2 + normal_w**2)
    normal = np.stack(
        (normal_u / length, normal_v / length, normal_w / length), axis=-1
    )
    return np.clip(normal * 0.5 + 0.5, 0.0, 1.0)


def ambient_occlusion_from_height(height, strength=4.0, floor=0.35):
    """Approximate ambient occlusion: shadow the cavities below the local mean."""
    local = tileable_blur(height, 1.5)
    cavity = np.clip(local - height, 0.0, None)
    return np.clip(1.0 - cavity * strength, floor, 1.0)


def wood_relief_arrays(size, seed):
    """Height, roughness and ambient occlusion fields for sawn fir."""
    columns = np.linspace(0.0, 1.0, size, endpoint=False)[None, :]

    broad = fft_noise(size, 42, 42, seed + 1)
    medium = fft_noise(size, 13, 13, seed + 2)
    fine = fft_noise(size, 2.0, 2.0, seed + 3)
    knots, knot_halo = knot_field(size, 2, seed + 5)

    warp = (medium - 0.5) * 0.20 + (broad - 0.5) * 0.25 + knot_halo * 0.12
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (columns * 13 + warp))
    grain = 0.5 + 0.5 * np.sin(2 * np.pi * (columns * 90 + warp * 3.0))
    tone = np.clip(0.5 + (rings - 0.5) * 0.34 + (grain - 0.5) * 0.05, 0.0, 1.0)
    lines = (0.5 + 0.5 * np.sin(2 * np.pi * (columns * 13 + warp))) ** 10

    height = (
        0.52
        + (grain - 0.5) * 0.16
        + (fine - 0.5) * 0.10
        - lines * 0.20
        - knots * 0.28
        + knot_halo * 0.05
    )
    height = np.clip(height, 0.0, 1.0)

    roughness = 0.78 + (tone - 0.5) * 0.16 + (fine - 0.5) * 0.16 + knots * 0.10
    roughness = np.clip(roughness, 0.45, 0.95)

    return height, roughness, ambient_occlusion_from_height(height)


def edge_deposit_masks(size, seed):
    """Wax and propolis coverage along the long edges of a strip."""
    columns = np.linspace(0.0, 1.0, size, endpoint=False)[None, :]
    from_edge = np.minimum(columns, 1.0 - columns)

    band = np.clip(1.0 - from_edge / 0.10, 0.0, 1.0)
    rim = np.clip(1.0 - from_edge / 0.04, 0.0, 1.0)

    wax_noise = fft_noise(size, 9, 4, seed + 10)
    wax = band * np.clip((wax_noise - 0.45) * 2.0, 0.0, 1.0) * 0.55

    propolis_noise = fft_noise(size, 14, 5, seed + 11)
    propolis = np.clip(
        rim * np.clip((propolis_noise - 0.35) * 2.2, 0.0, 1.0) * 0.85
        + band * np.clip((propolis_noise - 0.62) * 3.0, 0.0, 1.0) * 0.6,
        0.0,
        1.0,
    )
    return wax, propolis


def edge_relief_arrays(size, seed):
    """Height, roughness and ambient occlusion for wood with wax and propolis."""
    height, roughness, occlusion = wood_relief_arrays(size, seed)
    wax, propolis = edge_deposit_masks(size, seed)

    height = np.clip(height + wax * 0.06 + propolis * 0.10, 0.0, 1.0)
    roughness = roughness * (1.0 - wax) + 0.45 * wax
    roughness = roughness * (1.0 - propolis) + 0.32 * propolis
    return height, np.clip(roughness, 0.30, 0.95), occlusion


def metal_relief_arrays(size, seed):
    """Height, roughness, ambient occlusion and metalness for galvanised metal."""
    blotches = fft_noise(size, 16, 16, seed + 20)
    brushed = fft_noise(size, 1.0, 18.0, seed + 21)
    grain = fft_noise(size, 1.2, 1.2, seed + 22)

    height = (
        0.5
        + (brushed - 0.5) * 0.16
        + (blotches - 0.5) * 0.10
        + (grain - 0.5) * 0.06
    )
    roughness = np.clip(
        0.32 + (0.5 - brushed) * 0.12 + (blotches - 0.5) * 0.08, 0.16, 0.55
    )
    occlusion = np.clip(0.88 + blotches * 0.12, 0.70, 1.0)
    metalness = np.clip(0.85 + (blotches - 0.5) * 0.06, 0.70, 1.0)
    return np.clip(height, 0.0, 1.0), roughness, occlusion, metalness


def painted_texture_maps(size, seed):
    """Satin yellow paint over fir: the film fills the fine grain, but the
    growth rings still show faintly through it, as on a new painted hive."""
    wood_height, _, _ = wood_relief_arrays(size, seed)
    # The paint film levels the finest grain and keeps only the broad relief.
    levelled = tileable_blur(wood_height, 2.0)
    orange_peel = fft_noise(size, 1.5, 1.5, seed + 40)
    sheen = fft_noise(size, 24, 24, seed + 41)
    broad = fft_noise(size, 40, 40, seed + 42)

    height = np.clip(
        0.5 + (levelled - 0.5) * 0.45 + (orange_peel - 0.5) * 0.04, 0.0, 1.0
    )
    roughness = np.clip(
        0.48 + (sheen - 0.5) * 0.08 + (orange_peel - 0.5) * 0.04, 0.38, 0.60
    )
    occlusion = ambient_occlusion_from_height(height, strength=2.0, floor=0.75)

    shade = 1.0 + (levelled - levelled.mean()) * 0.12 + (broad - 0.5) * 0.04
    colour = np.array(PAINT_COLOUR) * shade[..., None]
    return {
        "basecolor": np.clip(colour, 0.0, 1.0),
        "normal": normal_map_from_height(height, 2.5),
        "roughness": roughness,
        "ao": occlusion,
    }


def wood_texture_maps(size, seed):
    height, roughness, occlusion = wood_relief_arrays(size, seed)
    return {
        "basecolor": wood_color_array(size, seed),
        "normal": normal_map_from_height(height, 4.0),
        "roughness": roughness,
        "ao": occlusion,
    }


def edge_texture_maps(size, seed):
    height, roughness, occlusion = edge_relief_arrays(size, seed)
    return {
        "basecolor": edge_color_array(size, seed),
        "normal": normal_map_from_height(height, 3.5),
        "roughness": roughness,
        "ao": occlusion,
    }


def metal_texture_maps(size, seed):
    height, roughness, occlusion, metalness = metal_relief_arrays(size, seed)
    return {
        "basecolor": metal_color_array(size, seed),
        "normal": normal_map_from_height(height, 2.0),
        "roughness": roughness,
        "ao": occlusion,
        "metalness": metalness,
    }


TEXTURE_SET_GENERATORS = {
    "hive-wood": wood_texture_maps,
    "hive-wax-propolis": edge_texture_maps,
    "hive-metal": metal_texture_maps,
    "hive-paint": painted_texture_maps,
}


def box_downsample(image):
    """Halve a tileable texture with a 2x2 box filter, keeping it seamless."""
    if image.ndim == 2:
        height, width = image.shape
        return image.reshape(height // 2, 2, width // 2, 2).mean(axis=(1, 3))

    height, width, channels = image.shape
    return image.reshape(height // 2, 2, width // 2, 2, channels).mean(axis=(1, 3))


def downsample_texture_map(name, image):
    small = box_downsample(image)
    if name == "normal":
        centred = small * 2.0 - 1.0
        length = np.linalg.norm(centred, axis=-1, keepdims=True)
        small = centred / np.maximum(length, 1e-6) * 0.5 + 0.5
    return np.clip(small, 0.0, 1.0)


def write_png(path, image):
    """Write an RGB 8-bit PNG without Blender's colour management in the way."""
    if image.ndim == 2:
        image = np.repeat(image[..., None], 3, axis=2)
    data = np.clip(np.rint(image * 255.0), 0, 255).astype(np.uint8)
    height, width, _ = data.shape

    raw = bytearray()
    for row in data:
        raw.append(0)
        raw.extend(row.tobytes())

    def chunk(kind, payload):
        return (
            struct.pack(">I", len(payload))
            + kind
            + payload
            + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)
        )

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    with open(path, "wb") as png:
        png.write(b"\x89PNG\r\n\x1a\n")
        png.write(chunk(b"IHDR", header))
        png.write(chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
        png.write(chunk(b"IEND", b""))


def encode_ktx2(encoder, png_path, output_path, *, srgb, normal_map):
    """Encode a PNG to KTX2 (Basis Universal, ETC1S) with embedded mipmaps."""
    command = [
        encoder,
        "-ktx2",
        "-mipmap",
        "-q",
        BASISU_QUALITY,
        "-effort",
        BASISU_EFFORT,
        "-srgb" if srgb else "-linear",
    ]
    if normal_map:
        command.append("-normal_map")
    command.extend(["-output_file", output_path, png_path])

    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(
            f"basisu failed for {os.path.basename(png_path)}:\n"
            f"{result.stdout}\n{result.stderr}"
        )


def load_texture_manifest():
    path = os.path.join(repo_root(), TEXTURE_MANIFEST)
    with open(path, encoding="utf-8") as manifest_file:
        return json.load(manifest_file)


def generate_texture_sets(temp_directory):
    """Bake every PBR set and encode each map at every tier resolution as KTX2."""
    encoder = shutil.which(BASISU_ENCODER)
    if encoder is None:
        raise SystemExit(
            "Missing the Basis Universal encoder. Install it with "
            "`brew install basis_universal` or set BASISU=/path/to/basisu."
        )

    manifest = load_texture_manifest()
    supported = tuple(manifest["resolutions"])
    if supported != TEXTURE_RESOLUTIONS:
        raise ValueError(
            f"shared/textures.json resolutions {supported} do not match the "
            f"model script {TEXTURE_RESOLUTIONS}."
        )

    output_root = os.path.join(repo_root(), TEXTURE_DIRECTORY)
    shutil.rmtree(output_root, ignore_errors=True)
    for resolution in TEXTURE_RESOLUTIONS:
        os.makedirs(os.path.join(output_root, str(resolution)), exist_ok=True)

    for texture_set in manifest["sets"]:
        name = texture_set["name"]
        generator = TEXTURE_SET_GENERATORS.get(name)
        if generator is None:
            raise ValueError(f"shared/textures.json names no generator for {name}.")
        seed = TEXTURE_SET_SEEDS[name]
        baked = generator(TEXTURE_BASE_RESOLUTION, seed)

        for resolution in TEXTURE_RESOLUTIONS:
            maps = {
                map_name: (
                    baked[map_name]
                    if resolution == TEXTURE_BASE_RESOLUTION
                    else downsample_texture_map(map_name, baked[map_name])
                )
                for map_name in texture_set["maps"]
            }

            for map_name, image in maps.items():
                png_path = os.path.join(
                    temp_directory, f"{name}-{map_name}-{resolution}.png"
                )
                output_path = os.path.join(
                    output_root, str(resolution), f"{name}-{map_name}.ktx2"
                )
                write_png(png_path, image)
                encode_ktx2(
                    encoder,
                    png_path,
                    output_path,
                    srgb=map_name == "basecolor",
                    normal_map=map_name == "normal",
                )


def face_uvs(points, edge_mode, edge_u_repeat=1.0):

    """Planar UVs with grain running along the face's longest in-plane axis."""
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

    spans = [
        max(point[axis] for point in points) - min(point[axis] for point in points)
        for axis in axes
    ]
    if spans[0] >= spans[1]:
        length_axis, width_axis = axes[0], axes[1]
        width_span = spans[1]
    else:
        length_axis, width_axis = axes[1], axes[0]
        width_span = spans[0]

    if edge_mode:
        width_min = min(point[width_axis] for point in points)
        return [
            (
                (point[width_axis] - width_min)
                / width_span
                * edge_u_repeat
                if width_span > 0
                else 0.0,
                point[length_axis] / EDGE_TILE_METRES,
            )
            for point in points
        ]

    return [
        (point[width_axis] / UV_TILE_METRES, point[length_axis] / UV_TILE_METRES)
        for point in points
    ]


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

# The four side faces of LOCAL_FACES and the outward axis and sign of each:
# 2 is minimum Y, 3 maximum X, 4 maximum Y and 5 minimum X.
SIDE_FACE_AXES = {2: (1, -1), 3: (0, 1), 4: (1, 1), 5: (0, -1)}


def faces_outward(index, minimum, maximum):
    """Whether a side face of a box looks away from the part's vertical axis.

    Parts are built around X = Y = 0, so a wall's outer face looks away from
    it and its inner face looks back towards it. Top and bottom faces never
    count: the rims of the boxes stay bare fir (SPEC 3.3).
    """
    if index not in SIDE_FACE_AXES:
        return False
    axis, sign = SIDE_FACE_AXES[index]
    plane = maximum[axis] if sign > 0 else minimum[axis]
    return plane * sign > 1e-9


def add_boxes(
    name,
    boxes,
    material,
    top_material=None,
    edge_uvs=False,
    edge_top_uvs=False,
    edge_u_repeat=1.0,
    paint_material=None,
):
    """One mesh of axis-aligned boxes.

    ``top_material`` goes on the top faces (wax and propolis on the rims) and
    ``paint_material`` on the side faces that look outwards (SPEC 3.3).
    """
    vertices = []
    faces = []
    uvs = []
    slots = [material]
    if top_material is not None:
        slots.append(top_material)
    if paint_material is not None:
        slots.append(paint_material)
    material_indices = []

    for minimum, maximum in boxes:
        min_x, min_y, min_z = minimum
        max_x, max_y, max_z = maximum
        offset = len(vertices)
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

        vertices.extend(corners)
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

        for index, face in enumerate(LOCAL_FACES):
            points = [corners[vertex] for vertex in face]
            is_edge = top_material is not None and index == TOP_FACE_INDEX
            uvs.extend(
                face_uvs(
                    points,
                    edge_uvs or (edge_top_uvs and is_edge),
                    edge_u_repeat,
                )
            )
            if is_edge:
                face_material = top_material
            elif paint_material is not None and faces_outward(index, minimum, maximum):
                face_material = paint_material
            else:
                face_material = material
            material_indices.append(slots.index(face_material))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for loop, uv in zip(uv_layer.data, uvs):
        loop.uv = uv

    obj = bpy.data.objects.new(name, mesh)
    for slot in slots:
        obj.data.materials.append(slot)
    if len(slots) > 1:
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
    edge_uvs=False,
    edge_top_uvs=False,
    edge_u_repeat=1.0,
    paint_material=None,
):
    return add_boxes(
        name,
        [(minimum, maximum)],
        material,
        top_material=top_material,
        edge_uvs=edge_uvs,
        edge_top_uvs=edge_top_uvs,
        edge_u_repeat=edge_u_repeat,
        paint_material=paint_material,
    )


def add_wires(name, wires, material, segments=8):
    """One mesh of round wires running along Y, each a low-poly cylinder.

    ``wires`` items are ``(x, y_start, y_end, z_centre, radius)``. The wires
    share one metal material and stay in a single mesh so the GLB stays light.
    """
    vertices = []
    vertex_uvs = []
    faces = []

    for x, y_start, y_end, z_centre, radius in wires:
        offset = len(vertices)
        for y in (y_start, y_end):
            for index in range(segments):
                angle = 2 * math.pi * index / segments
                vertices.append(
                    (
                        x + radius * math.cos(angle),
                        y,
                        z_centre + radius * math.sin(angle),
                    )
                )
                vertex_uvs.append((index / segments, y / UV_TILE_METRES))

        for index in range(segments):
            next_index = (index + 1) % segments
            bottom = offset + index
            bottom_next = offset + next_index
            top = offset + segments + index
            top_next = offset + segments + next_index
            faces.append((bottom, bottom_next, top_next, top))
        faces.append(tuple(offset + index for index in range(segments)))
        faces.append(tuple(offset + segments + index for index in range(segments)))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for polygon in mesh.polygons:
        for loop_index in polygon.loop_indices:
            vertex_index = mesh.loops[loop_index].vertex_index
            uv_layer.data[loop_index].uv = vertex_uvs[vertex_index]

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    recalc_face_normals(obj)
    return obj


def recalc_face_normals(obj):
    """Make every face point outward, so single-sided glTF materials show."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()


def box_hexahedron(minimum, maximum):
    """Eight corners of an axis-aligned box, in the order ``add_boxes`` uses."""
    min_x, min_y, min_z = minimum
    max_x, max_y, max_z = maximum
    return [
        (min_x, min_y, min_z),
        (max_x, min_y, min_z),
        (max_x, max_y, min_z),
        (min_x, max_y, min_z),
        (min_x, min_y, max_z),
        (max_x, min_y, max_z),
        (max_x, max_y, max_z),
        (min_x, max_y, max_z),
    ]


def add_slabs(name, slabs, material):
    """One mesh from six-faced slabs, each given by eight corners.

    The corners follow ``LOCAL_FACES``: one quad, then the matching quad on the
    opposite side. Faces are made to point outward afterwards.
    """
    vertices = []
    faces = []
    uvs = []
    for slab in slabs:
        offset = len(vertices)
        vertices.extend(slab)
        for face in LOCAL_FACES:
            faces.append(tuple(offset + index for index in face))
            uvs.extend(face_uvs([slab[index] for index in face], False))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for loop, uv in zip(uv_layer.data, uvs):
        loop.uv = uv

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    recalc_face_normals(obj)
    return obj


def add_bent_sheet(
    name,
    *,
    box_width,
    projection,
    slope,
    thickness,
    y_wall,
    z_wall,
    flange_height,
    lip_height,
    side_height,
    material,
):
    """Galvanised sheet bent into an entrance canopy, as one mesh.

    The sheet is folded up against the front wall (``y_wall``) for
    ``flange_height``, then runs forward (toward -Y) and down by ``slope``
    radians for ``projection`` from ``z_wall``, the height of its underside at
    the wall, and ends in a drip edge folded down by ``lip_height``.

    The sheet is as wide as the box (``box_width``) plus its own thickness on
    each side, and both ends are folded down by ``side_height``, over the
    outside of the wooden porch side panels it rests on.
    """
    half_box = box_width / 2
    half_width = half_box + thickness
    y_front = y_wall - projection
    z_front = z_wall - projection * math.tan(slope)

    slabs = [
        # Flange folded up against the front wall.
        box_hexahedron(
            (-half_width, y_wall - thickness, z_wall),
            (half_width, y_wall, z_wall + thickness + flange_height),
        ),
        # Sloped sheet: bottom quad, then top quad.
        [
            (-half_width, y_front, z_front),
            (half_width, y_front, z_front),
            (half_width, y_wall, z_wall),
            (-half_width, y_wall, z_wall),
            (-half_width, y_front, z_front + thickness),
            (half_width, y_front, z_front + thickness),
            (half_width, y_wall, z_wall + thickness),
            (-half_width, y_wall, z_wall + thickness),
        ],
        # Drip edge folded down at the front.
        box_hexahedron(
            (-half_width, y_front, z_front - lip_height),
            (half_width, y_front + thickness, z_front + thickness),
        ),
    ]

    # Side flanges: their top edge follows the top of the sloped sheet.
    def top_at(y):
        return z_wall + thickness + (y - y_wall) * math.tan(slope)

    profile = [
        (y_front, top_at(y_front) - side_height),
        (y_wall, top_at(y_wall) - side_height),
        (y_wall, top_at(y_wall)),
        (y_front, top_at(y_front)),
    ]
    for outer, inner in ((-half_width, -half_box), (half_width, half_box)):
        slabs.append(
            [(outer, y, z) for y, z in profile] + [(inner, y, z) for y, z in profile]
        )

    return add_slabs(name, slabs, material)


def split_boxes_at_x(boxes, split=0.0):
    """Split axis-aligned boxes into left and right halves along X."""
    left = []
    right = []

    for minimum, maximum in boxes:
        if maximum[0] <= split:
            left.append((minimum, maximum))
        elif minimum[0] >= split:
            right.append((minimum, maximum))
        else:
            left.append((minimum, (split, maximum[1], maximum[2])))
            right.append(((split, minimum[1], minimum[2]), maximum))

    return left, right


def subtract_recess_along_x(minimum, maximum, outer_side, depth, y_range, z_range):
    """Split a box to leave a rectangular recess in its outer X face.

    ``outer_side`` is ``"xmin"`` or ``"xmax"``; ``depth`` cuts inward from that
    face; ``y_range`` and ``z_range`` are the extents of the recess in the two
    other axes (Blender Y is depth, Z is up). Returns the remaining wall boxes
    and the recess cavity bounds.
    """
    x_min, y_min, z_min = minimum
    x_max, y_max, z_max = maximum
    y_start, y_end = y_range
    z_start, z_end = z_range

    if not (y_min < y_start < y_end < y_max):
        raise ValueError("The recess must sit inside the wall.")
    if not (z_min < z_start < z_end < z_max):
        raise ValueError("The recess must sit inside the wall height.")
    if not 0 < depth < x_max - x_min:
        raise ValueError("The recess must be shallower than the wall.")

    if outer_side == "xmin":
        inner = x_min + depth
        outer_boxes = [
            ((x_min, y_min, z_min), (inner, y_start, z_max)),
            ((x_min, y_end, z_min), (inner, y_max, z_max)),
            ((x_min, y_start, z_min), (inner, y_end, z_start)),
            ((x_min, y_start, z_end), (inner, y_end, z_max)),
        ]
        behind = ((inner, y_min, z_min), (x_max, y_max, z_max))
        recess = ((x_min, y_start, z_start), (inner, y_end, z_end))
    elif outer_side == "xmax":
        inner = x_max - depth
        outer_boxes = [
            ((inner, y_min, z_min), (x_max, y_start, z_max)),
            ((inner, y_end, z_min), (x_max, y_max, z_max)),
            ((inner, y_start, z_min), (x_max, y_end, z_start)),
            ((inner, y_start, z_end), (x_max, y_end, z_max)),
        ]
        behind = ((x_min, y_min, z_min), (inner, y_max, z_max))
        recess = ((inner, y_start, z_start), (x_max, y_end, z_end))
    else:
        raise ValueError('outer_side must be "xmin" or "xmax".')

    return outer_boxes + [behind], recess


def handle_boxes(recess, hardware, inset=HARDWARE_INSET_METRES):
    """Metal U-shaped folding handle lying flat inside its recess."""
    (x_min, y_min, z_min), (x_max, y_max, z_max) = recess
    arm_width = hardware["handleArmWidth"] * MM_TO_M
    grip_height = hardware["handleGripHeight"] * MM_TO_M

    x0, x1 = x_min + inset, x_max - inset
    y0, y1 = y_min + inset, y_max - inset
    z0, z1 = z_min + inset, z_max - inset

    if arm_width * 2 >= y1 - y0:
        raise ValueError("The handle arms do not fit across the grip.")
    if grip_height >= z1 - z0:
        raise ValueError("The handle grip must be shorter than the handle.")

    return [
        ((x0, y0, z0), (x1, y0 + arm_width, z1)),
        ((x0, y1 - arm_width, z0), (x1, y1, z1)),
        ((x0, y0, z0), (x1, y1, z0 + grip_height)),
    ]


def handhold_liner_boxes(recess, liner_thickness):
    """Wooden liner at the back of a hand-hold recess."""
    (x_min, y_min, z_min), (x_max, y_max, z_max) = recess

    if x_min < 0:
        return [((x_max - liner_thickness, y_min, z_min), (x_max, y_max, z_max))]
    return [((x_min, y_min, z_min), (x_min + liner_thickness, y_max, z_max))]


def corner_clip_boxes(length, depth, y_bottom, y_top, hardware, leg_width=None):
    """Metal L-shaped migratory clips at the four vertical corners.

    ``leg_width`` overrides the leg length in millimetres; the bottom board
    uses shorter legs so its clips clear the entrance and the tray slot.
    """
    width = (leg_width if leg_width is not None else hardware["cornerClipWidth"]) * MM_TO_M
    height = hardware["cornerClipHeight"] * MM_TO_M
    thickness = hardware["cornerClipThickness"] * MM_TO_M
    proud = hardware["cornerClipProud"] * MM_TO_M

    half_length = length / 2
    half_depth = depth / 2
    # Flush with the component top: the piece above touches the clip instead of
    # overlapping it.
    top = y_top
    bottom = y_top - height

    if bottom < y_bottom:
        raise ValueError("The corner clips do not fit on the component.")
    if width * 2 >= depth or width * 2 >= length:
        raise ValueError("The corner clips must not meet in the middle.")

    boxes = []
    for x_sign in (-1, 1):
        for y_sign in (-1, 1):
            if x_sign > 0:
                x_outer = half_length
                x_plate = (x_outer + proud - thickness, x_outer + proud)
                x_leg = (half_length - width, half_length)
            else:
                x_outer = -half_length
                x_plate = (x_outer - proud, x_outer - proud + thickness)
                x_leg = (-half_length, -half_length + width)

            if y_sign > 0:
                y_outer = half_depth
                y_plate = (y_outer + proud - thickness, y_outer + proud)
                y_leg = (half_depth - width, half_depth)
            else:
                y_outer = -half_depth
                y_plate = (y_outer - proud, y_outer - proud + thickness)
                y_leg = (-half_depth, -half_depth + width)

            boxes.append(
                ((x_plate[0], y_leg[0], bottom), (x_plate[1], y_leg[1], top))
            )
            boxes.append(
                ((x_leg[0], y_plate[0], bottom), (x_leg[1], y_plate[1], top))
            )

    return boxes


def cut_cylinder_hole(obj, radius, depth, centre):
    """Cut a vertical round hole through a mesh object and apply the boolean."""
    # Booleans need consistent outward normals; the box builder does not set
    # them explicitly.
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48, radius=radius, depth=depth * 2, location=centre
    )
    cutter = bpy.context.active_object
    modifier = obj.modifiers.new(name="FeederHole", type="BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.object = cutter
    modifier.solver = "EXACT"
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def make_material(name, base_color, roughness, metallic=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled is not None:
        principled.inputs["Base Color"].default_value = (*base_color, 1.0)
        principled.inputs["Roughness"].default_value = roughness
        principled.inputs["Metallic"].default_value = metallic
    return material


def create_materials():
    """Build the materials; the app layers the baked KTX2 maps on at runtime.

    The base-colour, roughness and metalness values here are only the flat
    fallback shown before the texture set for the active tier arrives.
    """
    return {
        "wood": make_material("HiveWood", (0.85, 0.74, 0.55), 0.80),
        "edge": make_material("HiveWaxPropolis", (0.84, 0.72, 0.53), 0.70),
        "metal": make_material("HiveMetal", (0.64, 0.65, 0.67), 0.32, metallic=0.85),
        "paint": make_material("HivePaint", PAINT_COLOUR, 0.48),
        "screen": make_material(
            "HiveScreen", (0.30, 0.31, 0.32), 0.55, metallic=0.30
        ),
    }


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


def build_box(
    root_name,
    box,
    frame,
    rest,
    materials,
    hardware=None,
    handles=False,
    handholds=False,
    corner_clips=False,
    canopy=None,
    porch_bottom=0.0,
):
    """Build an open box with the cold-way top-bar rebates and castellations.

    The frames are cold-way: their top bars run front to back (Blender Y) and
    the lugs rest on a shelf cut into the front and back walls. The notched
    metal castellation strips on those shelves set the frame spacing. The two
    long sides can carry a folded metal handle (brood box), a hand-hold recess
    (super) and metal migratory corner clips.
    """
    wood = materials["wood"]
    edge = materials["edge"]
    metal = materials["metal"]
    paint = materials["paint"]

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

    left_lower = [
        (
            (-half_width, -half_internal_depth, 0.0),
            (-half_width + wall_thickness, half_internal_depth, shelf_top),
        )
    ]
    right_lower = [
        (
            (half_width - wall_thickness, -half_internal_depth, 0.0),
            (half_width, half_internal_depth, shelf_top),
        )
    ]
    hardware_parts = []

    if (handles or handholds) and hardware is None:
        raise ValueError("Hardware dimensions are required for handles or hand-holds.")

    if handles:
        handle_height = hardware["handleHeight"] * MM_TO_M
        handle_width = hardware["handleWidth"] * MM_TO_M
        handle_thickness = hardware["handleThickness"] * MM_TO_M
        centre = wall_height * 0.5
        y_range = (-handle_width / 2, handle_width / 2)
        z_range = (centre - handle_height / 2, centre + handle_height / 2)

        if z_range[1] >= shelf_top:
            raise ValueError("The folding handle must fit below the frame rebate.")

        minimum, maximum = left_lower[0]
        left_lower, left_recess = subtract_recess_along_x(
            minimum, maximum, "xmin", handle_thickness, y_range, z_range
        )
        minimum, maximum = right_lower[0]
        right_lower, right_recess = subtract_recess_along_x(
            minimum, maximum, "xmax", handle_thickness, y_range, z_range
        )

        hardware_parts.append(
            add_boxes(f"{root_name}_HandleLeft", handle_boxes(left_recess, hardware), metal)
        )
        hardware_parts.append(
            add_boxes(f"{root_name}_HandleRight", handle_boxes(right_recess, hardware), metal)
        )

    if handholds:
        handhold_height = hardware["handholdHeight"] * MM_TO_M
        handhold_width = hardware["handholdWidth"] * MM_TO_M
        handhold_depth = hardware["handholdDepth"] * MM_TO_M
        liner_thickness = hardware["handholdLinerThickness"] * MM_TO_M
        centre = wall_height * 0.5
        y_range = (-handhold_width / 2, handhold_width / 2)
        z_range = (centre - handhold_height / 2, centre + handhold_height / 2)

        if z_range[1] >= shelf_top:
            raise ValueError("The hand-hold recess must fit below the frame rebate.")

        minimum, maximum = left_lower[0]
        left_lower, left_recess = subtract_recess_along_x(
            minimum, maximum, "xmin", handhold_depth, y_range, z_range
        )
        minimum, maximum = right_lower[0]
        right_lower, right_recess = subtract_recess_along_x(
            minimum, maximum, "xmax", handhold_depth, y_range, z_range
        )

        hardware_parts.append(
            add_boxes(
                f"{root_name}_HandHoldLeft",
                handhold_liner_boxes(left_recess, liner_thickness),
                wood,
            )
        )
        hardware_parts.append(
            add_boxes(
                f"{root_name}_HandHoldRight",
                handhold_liner_boxes(right_recess, liner_thickness),
                wood,
            )
        )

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
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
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
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
        ),
        # The upper side walls reach into the rebate zone so the four top
        # corners stay closed; below the shelf they stop at the interior.
        add_boxes(
            f"{root_name}_WallLeft",
            left_lower
            + [
                (
                    (-half_width, front_notch_outer, shelf_top),
                    (-half_width + wall_thickness, back_notch_outer, wall_height),
                )
            ],
            wood,
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
        ),
        add_boxes(
            f"{root_name}_WallRight",
            right_lower
            + [
                (
                    (half_width - wall_thickness, front_notch_outer, shelf_top),
                    (half_width, back_notch_outer, wall_height),
                )
            ],
            wood,
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
        ),
    ]

    parts.extend(hardware_parts)

    if corner_clips:
        if hardware is None:
            raise ValueError("Hardware dimensions are required for the corner clips.")
        parts.append(
            add_boxes(
                f"{root_name}_CornerClips",
                corner_clip_boxes(external_width, external_depth, 0.0, wall_height, hardware),
                metal,
            )
        )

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

    if canopy is not None:
        projection = canopy["projection"] * MM_TO_M
        slope = math.radians(canopy["slopeDegrees"])
        mount_height = canopy["mountHeight"] * MM_TO_M
        sheet_thickness = canopy["sheetThickness"] * MM_TO_M
        flange_height = canopy["backFlangeHeight"] * MM_TO_M
        lip_height = canopy["frontLipHeight"] * MM_TO_M
        side_height = canopy["sideFlangeHeight"] * MM_TO_M
        panel_thickness = canopy["sidePanelThickness"] * MM_TO_M
        panel_depth = canopy["sidePanelDepth"] * MM_TO_M
        batten_height = canopy["battenHeight"] * MM_TO_M
        batten_depth = canopy["battenDepth"] * MM_TO_M

        if not 0.0 < slope < math.pi / 2:
            raise ValueError("The entrance canopy slope must be between 0 and 90 degrees.")
        if batten_depth >= projection:
            raise ValueError("The canopy batten must sit under the sheet.")
        if panel_depth > projection:
            raise ValueError("The porch side panels must sit under the canopy.")
        if 2 * panel_thickness >= external_width:
            raise ValueError("The porch side panels are thicker than the box.")

        # The sheet is fixed high on the front wall, as in the Pitarresi
        # drawing, with its flange folded up below the corner clips.
        flange_top = mount_height + sheet_thickness + flange_height
        clip_bottom = wall_height
        if corner_clips:
            clip_bottom -= hardware["cornerClipHeight"] * MM_TO_M
        if flange_top > clip_bottom:
            raise ValueError("The entrance canopy flange reaches the corner clips.")

        # The wooden batten sits under the sheet against the wall; its top
        # follows the sheet down to its front face.
        batten_top = mount_height - batten_depth * math.tan(slope)
        batten_bottom = batten_top - batten_height
        z_front = mount_height - projection * math.tan(slope)
        lip_bottom = z_front - lip_height
        side_bottom = z_front + sheet_thickness - side_height
        if min(batten_bottom, lip_bottom, side_bottom) <= 0.0:
            raise ValueError("The entrance canopy is too low on the front wall.")

        front_wall = -half_depth
        parts.append(
            add_bent_sheet(
                f"{root_name}_Canopy",
                box_width=external_width,
                projection=projection,
                slope=slope,
                thickness=sheet_thickness,
                y_wall=front_wall,
                z_wall=mount_height,
                flange_height=flange_height,
                lip_height=lip_height,
                side_height=side_height,
                material=metal,
            )
        )
        # The batten runs across the front wall, between the porch side panels.
        half_batten = external_width / 2 - panel_thickness
        parts.append(
            add_box(
                f"{root_name}_CanopyBatten",
                (-half_batten, front_wall - batten_depth, batten_bottom),
                (half_batten, front_wall, batten_top),
                paint,
            )
        )

        # Porch: the box side walls carry on past the front wall as two wooden
        # panels, from the base of the bottom board (``porch_bottom``, below
        # the box) up to the underside of the canopy, which rests on them.
        def under_sheet(y):
            return mount_height + (y - front_wall) * math.tan(slope)

        y_panel_front = front_wall - panel_depth
        panel_profile = [
            (y_panel_front, porch_bottom),
            (front_wall, porch_bottom),
            (front_wall, under_sheet(front_wall)),
            (y_panel_front, under_sheet(y_panel_front)),
        ]
        half_box = external_width / 2
        for side, outer, inner in (
            ("Left", -half_box, -half_box + panel_thickness),
            ("Right", half_box, half_box - panel_thickness),
        ):
            parts.append(
                add_slabs(
                    f"{root_name}_Porch{side}",
                    [
                        [(outer, y, z) for y, z in panel_profile]
                        + [(inner, y, z) for y, z in panel_profile]
                    ],
                    paint,
                )
            )

    root = make_root(root_name)
    parent_parts(root, parts)
    return root, parts


def build_brood_box(box, frame, rest, hardware, canopy, board, materials):
    return build_box(
        "BroodBox",
        box,
        frame,
        rest,
        materials,
        hardware=hardware,
        handles=True,
        corner_clips=True,
        canopy=canopy,
        porch_bottom=-board["height"] * MM_TO_M,
    )


def build_super_box(box, frame, rest, hardware, materials):
    return build_box(
        "SuperBox",
        box,
        frame,
        rest,
        materials,
        hardware=hardware,
        handholds=True,
        corner_clips=True,
    )


def build_frame(root_name, frame, box, materials):
    """Build one empty frame in the cold-way orientation.

    The top bar runs front to back (Blender Y, exported to Z), so the frame
    slots into the box side by side across its width. The top bar ends are
    thinned into lugs that rest on the rebates.
    """
    material = materials["wood"]
    top_bar_material = materials["edge"]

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
            top_bar_material,
            edge_uvs=True,
            edge_u_repeat=2.0,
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


def build_brood_frame(frame, box, materials):
    return build_frame("BroodFrame", frame, box, materials)


def build_super_frame(frame, box, materials):
    return build_frame("SuperFrame", frame, box, materials)


def build_frame_rack(rack, frame, brood_box, super_box, materials):
    """Build the wooden frame rack that holds the inspected frames.

    Two rails carry the frame lugs, with the frames hung front to back, so the
    rack runs beside the hive. Four legs raise the rails and a cross brace at
    each end keeps them steady. Its slots take every frame of both boxes.
    """
    wood = materials["wood"]
    slot_spacing = rack["slotSpacing"] * MM_TO_M
    end_margin = rack["endMargin"] * MM_TO_M
    rail_width = rack["railWidth"] * MM_TO_M
    rail_thickness = rack["railThickness"] * MM_TO_M
    rail_height = rack["railHeight"] * MM_TO_M
    leg_width = rack["legWidth"] * MM_TO_M
    leg_depth = rack["legDepth"] * MM_TO_M
    brace_height = rack["braceHeight"] * MM_TO_M
    brace_elevation = rack["braceElevation"] * MM_TO_M

    slot_count = brood_box["frameCount"] + super_box["frameCount"]
    top_bar_length = brood_box["topBarLength"] * MM_TO_M
    lug_length = frame["lugLength"] * MM_TO_M
    rail_centre = top_bar_length / 2 - lug_length / 2
    depth = (slot_count - 1) * slot_spacing + 2 * end_margin
    half_depth = depth / 2
    rail_bottom = rail_height - rail_thickness
    leg_centre_y = half_depth - leg_depth / 2

    if slot_count < 1:
        raise ValueError("The frame rack needs at least one slot.")
    if rail_thickness >= rail_height:
        raise ValueError("The rack rails must fit inside the rack height.")
    if leg_depth > depth:
        raise ValueError("The rack legs do not fit across the rack depth.")
    if rail_width <= 0 or leg_width <= 0:
        raise ValueError("The rack rails and legs need a positive width.")

    # Blender is Z-up (the exporter turns it into glTF's Y-up): X is the rack
    # length, Y its depth front to back, and Z its height off the ground.
    rails = []
    legs = []
    for side in (-1.0, 1.0):
        x = side * rail_centre
        rails.append(
            (
                (x - rail_width / 2, -half_depth, rail_bottom),
                (x + rail_width / 2, half_depth, rail_height),
            )
        )
        for end in (-1.0, 1.0):
            y = end * leg_centre_y
            legs.append(
                (
                    (x - leg_width / 2, y - leg_depth / 2, 0.0),
                    (x + leg_width / 2, y + leg_depth / 2, rail_bottom),
                )
            )

    braces = [
        (
            (-rail_centre, end * leg_centre_y - leg_depth / 2, brace_elevation),
            (rail_centre, end * leg_centre_y + leg_depth / 2, brace_elevation + brace_height),
        )
        for end in (-1.0, 1.0)
    ]

    parts = [
        add_boxes("FrameRack_Rails", rails, wood),
        add_boxes("FrameRack_Legs", legs, wood),
        add_boxes("FrameRack_Braces", braces, wood),
    ]

    root = make_root("FrameRack")
    parent_parts(root, parts)
    return root, parts


def worker_bee_materials():
    """Flat PBR colours for the worker bee (SPEC §5, §9).

    The bee is a few millimetres wide, so its colour variation comes from the
    geometry and these material slots rather than from a baked KTX2 texture
    set. The app keeps these values when it layers the hive texture sets on.
    """
    return {
        "chitin": make_material("BeeChitin", (0.09, 0.055, 0.03), 0.55),
        "abdomen": make_material("BeeAbdomen", (0.36, 0.19, 0.035), 0.6),
        "stripe": make_material("BeeStripe", (0.02, 0.012, 0.008), 0.5),
        "wing": make_material("BeeWing", (0.28, 0.26, 0.2), 0.45),
        "eye": make_material("BeeEye", (0.02, 0.015, 0.01), 0.2),
    }


# The bee model is built in final glTF coordinates (X across the body, Y up,
# Z towards the head) and converted to Blender's Z-up space on the way out.
def final_point_to_blender(point):
    x, y, z = point
    return (x, -z, y)


def ellipsoid_piece(centre, radii, rings, segments):
    """Vertices and faces of a smooth ellipsoid, in final glTF coordinates.

    The polar axis runs along Y (dorsal to ventral), so the extremes of Z and X
    lie exactly on the requested radii: this keeps the model bounds equal to
    the shared worker-bee measurements.
    """
    cx, cy, cz = centre
    rx, ry, rz = radii
    vertices = [(cx, cy + ry, cz)]
    ring_indices = []

    for ring in range(1, rings):
        theta = math.pi * ring / rings
        sin_theta = math.sin(theta)
        cos_theta = math.cos(theta)
        ring_index = []
        for segment in range(segments):
            phi = 2 * math.pi * segment / segments
            ring_index.append(len(vertices))
            vertices.append(
                (
                    cx + rx * sin_theta * math.cos(phi),
                    cy + ry * cos_theta,
                    cz + rz * sin_theta * math.sin(phi),
                )
            )
        ring_indices.append(ring_index)

    bottom = len(vertices)
    vertices.append((cx, cy - ry, cz))

    faces = []
    first = ring_indices[0]
    for segment in range(segments):
        next_segment = (segment + 1) % segments
        faces.append((0, first[segment], first[next_segment]))

    for ring in range(len(ring_indices) - 1):
        current = ring_indices[ring]
        following = ring_indices[ring + 1]
        for segment in range(segments):
            next_segment = (segment + 1) % segments
            faces.append(
                (
                    current[segment],
                    following[segment],
                    following[next_segment],
                    current[next_segment],
                )
            )

    last = ring_indices[-1]
    for segment in range(segments):
        next_segment = (segment + 1) % segments
        faces.append((bottom, last[next_segment], last[segment]))

    return vertices, faces


def ellipsoid_band_piece(centre, radii, start, end, segments, steps=3, outward=1.06):
    """A thin band following an ellipsoid surface, from 0 to 1 along the body.

    The band follows the cross-section at several points, so the bulge of the
    abdomen never hides parts of it and it reads as a clean ring instead of a
    dashed material patch.
    """
    cx, cy, cz = centre
    rx, ry, rz = radii
    vertices = []
    for step in range(steps + 1):
        t = start + (end - start) * step / steps
        u = -1.0 + 2.0 * t
        scale = math.sqrt(max(0.0, 1.0 - u * u)) * outward
        z = cz + u * rz
        for segment in range(segments):
            phi = 2 * math.pi * segment / segments
            vertices.append(
                (
                    cx + rx * scale * math.cos(phi),
                    cy + ry * scale * math.sin(phi),
                    z,
                )
            )

    faces = []
    for step in range(steps):
        base = step * segments
        following = base + segments
        for segment in range(segments):
            next_segment = (segment + 1) % segments
            faces.append(
                (base + segment, base + next_segment, following + next_segment, following + segment)
            )
    return vertices, faces


def cylinder_piece(start, end, start_radius, end_radius, segments):
    """Vertices and faces of a low-poly cylinder, in final glTF coordinates."""
    start = tuple(start)
    end = tuple(end)
    axis = tuple(end[index] - start[index] for index in range(3))
    length = math.sqrt(sum(component * component for component in axis))
    if length == 0:
        raise ValueError("A bee leg segment cannot have zero length.")
    axis = tuple(component / length for component in axis)

    helper = (0.0, 1.0, 0.0)
    if abs(sum(axis[index] * helper[index] for index in range(3))) > 0.9:
        helper = (1.0, 0.0, 0.0)
    u = (
        axis[1] * helper[2] - axis[2] * helper[1],
        axis[2] * helper[0] - axis[0] * helper[2],
        axis[0] * helper[1] - axis[1] * helper[0],
    )
    u_length = math.sqrt(sum(component * component for component in u))
    u = tuple(component / u_length for component in u)
    v = (
        axis[1] * u[2] - axis[2] * u[1],
        axis[2] * u[0] - axis[0] * u[2],
        axis[0] * u[1] - axis[1] * u[0],
    )

    vertices = []
    for radius, centre in ((start_radius, start), (end_radius, end)):
        for segment in range(segments):
            phi = 2 * math.pi * segment / segments
            vertices.append(
                (
                    centre[0] + radius * (u[0] * math.cos(phi) + v[0] * math.sin(phi)),
                    centre[1] + radius * (u[1] * math.cos(phi) + v[1] * math.sin(phi)),
                    centre[2] + radius * (u[2] * math.cos(phi) + v[2] * math.sin(phi)),
                )
            )

    faces = []
    for segment in range(segments):
        next_segment = (segment + 1) % segments
        bottom = segment
        bottom_next = next_segment
        top = segments + segment
        top_next = segments + next_segment
        faces.append((bottom, bottom_next, top_next, top))
    faces.append(tuple(range(segments)))
    faces.append(tuple(segments + segment for segment in range(segments)))
    return vertices, faces


def add_worker_part(name, pieces, materials, root):
    """One mesh of bee pieces with their material slots, parented to the root."""
    vertices = []
    faces = []
    material_indices = []

    for piece in pieces:
        base = len(vertices)
        final_vertices = piece["vertices"]
        vertices.extend(final_point_to_blender(point) for point in final_vertices)
        for face in piece["faces"]:
            faces.append(tuple(base + index for index in face))
            material = piece["material"]
            if callable(material):
                centre_z = sum(final_vertices[index][2] for index in face) / len(face)
                material_indices.append(material(centre_z))
            else:
                material_indices.append(material)

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    for material in materials:
        obj.data.materials.append(material)
    for polygon, material_index in zip(mesh.polygons, material_indices):
        polygon.material_index = material_index
        polygon.use_smooth = True
    bpy.context.collection.objects.link(obj)
    recalc_face_normals(obj)
    obj.parent = root
    return obj


def build_worker_bee(bee, materials):
    """Build a realistic worker bee at real size, feet on the comb (SPEC §5).

    The body is an abdomen, thorax and head of smooth ellipsoids, the abdomen
    banded with darker stripes, folded wings on the back, two compound eyes,
    six bent legs and two antennae. The model is symmetric, sits with its feet
    on Y = 0 and faces +Z, so the app can stand it on either comb face.
    """
    _ = materials  # the bee has its own material palette
    bee_materials = worker_bee_materials()
    chitin = bee_materials["chitin"]
    abdomen_material = bee_materials["abdomen"]
    stripe = bee_materials["stripe"]
    wing_material = bee_materials["wing"]
    eye_material = bee_materials["eye"]

    abdomen_length = bee["abdomenLength"] * MM_TO_M
    abdomen_width = bee["abdomenWidth"] * MM_TO_M
    abdomen_height = bee["abdomenHeight"] * MM_TO_M
    thorax_length = bee["thoraxLength"] * MM_TO_M
    thorax_width = bee["thoraxWidth"] * MM_TO_M
    thorax_height = bee["thoraxHeight"] * MM_TO_M
    head_length = bee["headLength"] * MM_TO_M
    head_width = bee["headWidth"] * MM_TO_M
    head_height = bee["headHeight"] * MM_TO_M
    stand_height = bee["standHeight"] * MM_TO_M
    wing_length = bee["wingLength"] * MM_TO_M
    wing_width = bee["wingWidth"] * MM_TO_M
    leg_radius = bee["legRadius"] * MM_TO_M
    antenna_length = bee["antennaLength"] * MM_TO_M

    body_length = abdomen_length + thorax_length + head_length
    half_length = body_length / 2
    body_centre_y = stand_height + max(abdomen_height, thorax_height, head_height) / 2
    # The three body segments overlap along Z so the body reads as one piece;
    # the abdomen tail and the head front still sit exactly on the measured
    # extremes, which keeps the model bounds equal to dimensions.json.
    joint_overlap = thorax_length * 0.18
    abdomen_centre_z = -half_length + abdomen_length / 2 + joint_overlap
    abdomen_radius_z = abdomen_length / 2 + joint_overlap
    head_centre_z = half_length - head_length / 2 - joint_overlap
    head_radius_z = head_length / 2 + joint_overlap
    thorax_centre_z = (abdomen_centre_z + head_centre_z) / 2
    thorax_radius_z = thorax_length / 2 + joint_overlap

    abdomen_vertices, abdomen_faces = ellipsoid_piece(
        (0.0, body_centre_y, abdomen_centre_z),
        (abdomen_width / 2, abdomen_height / 2, abdomen_radius_z),
        rings=8,
        segments=10,
    )
    abdomen_centre = (0.0, body_centre_y, abdomen_centre_z)
    abdomen_radii = (abdomen_width / 2, abdomen_height / 2, abdomen_radius_z)
    abdomen_pieces = [
        {"vertices": abdomen_vertices, "faces": abdomen_faces, "material": 0}
    ]
    for band_start in (0.28, 0.5, 0.72):
        band_vertices, band_faces = ellipsoid_band_piece(
            abdomen_centre,
            abdomen_radii,
            band_start,
            band_start + 0.045,
            segments=10,
        )
        abdomen_pieces.append(
            {"vertices": band_vertices, "faces": band_faces, "material": 1}
        )

    root = make_root("WorkerBee")
    abdomen = add_worker_part(
        "WorkerBee_Abdomen",
        abdomen_pieces,
        [abdomen_material, stripe],
        root,
    )

    thorax_vertices, thorax_faces = ellipsoid_piece(
        (0.0, body_centre_y, thorax_centre_z),
        (thorax_width / 2, thorax_height / 2, thorax_radius_z),
        rings=4,
        segments=8,
    )
    thorax = add_worker_part(
        "WorkerBee_Thorax",
        [{"vertices": thorax_vertices, "faces": thorax_faces, "material": 0}],
        [chitin],
        root,
    )

    head_vertices, head_faces = ellipsoid_piece(
        (0.0, body_centre_y, head_centre_z),
        (head_width / 2, head_height / 2, head_radius_z),
        rings=4,
        segments=8,
    )
    eye_radius = (head_width * 0.16, head_height * 0.18, head_length * 0.18)
    head_pieces = [{"vertices": head_vertices, "faces": head_faces, "material": 0}]
    for side in (-1.0, 1.0):
        eye_vertices, eye_faces = ellipsoid_piece(
            (
                side * head_width * 0.28,
                body_centre_y + head_height * 0.1,
                head_centre_z + head_length * 0.15,
            ),
            eye_radius,
            rings=3,
            segments=6,
        )
        head_pieces.append({"vertices": eye_vertices, "faces": eye_faces, "material": 1})
    head = add_worker_part("WorkerBee_Head", head_pieces, [chitin, eye_material], root)

    wing_pieces = []
    wing_thickness = wing_width * 0.05
    wing_centre_z = abdomen_centre_z
    wing_centre_y = body_centre_y + abdomen_height / 2 + wing_thickness / 2
    for side in (-1.0, 1.0):
        for offset in (0.55, 1.2):
            wing_vertices, wing_faces = ellipsoid_piece(
                (side * offset * wing_width, wing_centre_y, wing_centre_z),
                (wing_width / 2, wing_thickness / 2, wing_length / 2),
                rings=2,
                segments=6,
            )
            wing_pieces.append(
                {"vertices": wing_vertices, "faces": wing_faces, "material": 0}
            )
    wings = add_worker_part("WorkerBee_Wings", wing_pieces, [wing_material], root)

    leg_pieces = []
    half_width = abdomen_width / 2
    foot_x = half_width - 2 * leg_radius
    knee_y = stand_height * 0.5
    leg_attach_y = body_centre_y - thorax_height * 0.32
    for side in (-1.0, 1.0):
        for index in (-1, 0, 1):
            z = thorax_centre_z + index * thorax_length * 0.3
            start = (side * thorax_width * 0.18, leg_attach_y, z)
            knee = (side * foot_x, knee_y, z + index * leg_radius * 2.0)
            foot = (side * foot_x, 0.0, z + index * leg_radius * 2.0)
            upper_vertices, upper_faces = cylinder_piece(
                start, knee, leg_radius, leg_radius * 0.9, segments=5
            )
            lower_vertices, lower_faces = cylinder_piece(
                knee, foot, leg_radius * 0.9, leg_radius * 0.7, segments=5
            )
            leg_pieces.append(
                {"vertices": upper_vertices, "faces": upper_faces, "material": 0}
            )
            leg_pieces.append(
                {"vertices": lower_vertices, "faces": lower_faces, "material": 0}
            )
    legs = add_worker_part("WorkerBee_Legs", leg_pieces, [chitin], root)

    antenna_pieces = []
    antenna_radius = leg_radius * 0.4
    head_front = half_length
    start_z = head_front - antenna_length * 0.6
    mid_z = head_front - antenna_length * 0.18
    tip_z = mid_z - antenna_length * 0.08
    for side in (-1.0, 1.0):
        start = (
            side * head_width * 0.2,
            body_centre_y + head_height * 0.35,
            start_z,
        )
        middle = (
            side * head_width * 0.4,
            body_centre_y + head_height * 0.05,
            mid_z,
        )
        tip = (
            side * head_width * 0.5,
            body_centre_y - head_height * 0.35,
            tip_z,
        )
        first_vertices, first_faces = cylinder_piece(
            start, middle, antenna_radius, antenna_radius * 0.9, segments=4
        )
        second_vertices, second_faces = cylinder_piece(
            middle, tip, antenna_radius * 0.9, antenna_radius * 0.6, segments=4
        )
        antenna_pieces.append(
            {"vertices": first_vertices, "faces": first_faces, "material": 0}
        )
        antenna_pieces.append(
            {"vertices": second_vertices, "faces": second_faces, "material": 0}
        )
    antennae = add_worker_part("WorkerBee_Antennae", antenna_pieces, [chitin], root)

    parts = [abdomen, thorax, head, wings, legs, antennae]
    return root, parts


def build_bottom_board(board, reducer, landing, hardware, materials):
    wood = materials["wood"]
    edge = materials["edge"]
    metal = materials["metal"]
    screen = materials["screen"]
    paint = materials["paint"]

    length = board["length"] * MM_TO_M
    width = board["width"] * MM_TO_M
    height = board["height"] * MM_TO_M
    rim_width = board["rimWidth"] * MM_TO_M
    screen_thickness = board["screenThickness"] * MM_TO_M
    tray_length = board["trayLength"] * MM_TO_M
    tray_height = board["trayHeight"] * MM_TO_M
    entrance_width = reducer["width"] * MM_TO_M
    entrance_height = reducer["height"] * MM_TO_M
    runner_width = board["runnerWidth"] * MM_TO_M
    runner_height = board["runnerHeight"] * MM_TO_M
    landing_depth = landing["depth"] * MM_TO_M

    if 2 * runner_width >= length:
        raise ValueError("The bottom board runners must fit under the board.")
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
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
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
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
        ),
        add_box(
            "BottomBoard_RimLeft",
            (-half_length, -inner_half_width, 0.0),
            (-inner_half_length, inner_half_width, height),
            wood,
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
        ),
        add_box(
            "BottomBoard_RimRight",
            (inner_half_length, -inner_half_width, 0.0),
            (half_length, inner_half_width, height),
            wood,
            top_material=edge,
            edge_top_uvs=True,
            paint_material=paint,
        ),
        add_box(
            "BottomBoard_Screen",
            (-inner_half_length, -inner_half_width, screen_bottom),
            (inner_half_length, inner_half_width, entrance_bottom),
            screen,
        ),
        add_boxes(
            "BottomBoard_CornerClips",
            corner_clip_boxes(
                length,
                width,
                0.0,
                height,
                hardware,
                leg_width=hardware["bottomBoardCornerClipWidth"],
            ),
            metal,
        ),
    ]

    # Two runners along the sides raise the hive off the ground. They run
    # from the back edge to the front of the landing board, under the porch.
    runner_front = -half_width - landing_depth
    parts.extend(
        add_box(
            f"BottomBoard_Runner{side}",
            (x_min, runner_front, -runner_height),
            (x_min + runner_width, half_width, 0.0),
            paint,
        )
        for side, x_min in (
            ("Left", -half_length),
            ("Right", half_length - runner_width),
        )
    )

    root = make_root("BottomBoard")
    parent_parts(root, parts)
    return root, parts


def build_tray(board, materials):
    """Galvanised sheet-metal tray: a base sheet with four folded-up rims.

    The tray is bent from one sheet, like the roof: a flat base at the bottom
    and four rims folded up around its edges. Its outer footprint is the tray
    footprint, so it slides out of the back of the bottom board through the
    rear slot without clipping.
    """
    material = materials["metal"]

    length = board["trayLength"] * MM_TO_M
    width = board["trayWidth"] * MM_TO_M
    height = board["trayHeight"] * MM_TO_M
    sheet_thickness = board["traySheetThickness"] * MM_TO_M
    rim_height = board["trayRimHeight"] * MM_TO_M

    if sheet_thickness <= 0 or sheet_thickness >= height:
        raise ValueError("The tray sheet must be thinner than the tray.")
    if rim_height <= 0:
        raise ValueError("The tray rims must rise above the sheet.")
    if abs(sheet_thickness + rim_height - height) > 1e-9:
        raise ValueError("trayHeight must equal traySheetThickness + trayRimHeight.")

    half_length = length / 2
    half_width = width / 2

    boxes = [
        # Flat base of the folded sheet.
        (
            (-half_length, -half_width, 0.0),
            (half_length, half_width, sheet_thickness),
        ),
        # Rims folded up along the two long sides, front and back.
        (
            (-half_length, -half_width, sheet_thickness),
            (half_length, -half_width + sheet_thickness, height),
        ),
        (
            (-half_length, half_width - sheet_thickness, sheet_thickness),
            (half_length, half_width, height),
        ),
        # Rims folded up along the two short sides, between the long rims.
        (
            (-half_length, -half_width + sheet_thickness, sheet_thickness),
            (-half_length + sheet_thickness, half_width - sheet_thickness, height),
        ),
        (
            (half_length - sheet_thickness, -half_width + sheet_thickness, sheet_thickness),
            (half_length, half_width - sheet_thickness, height),
        ),
    ]

    parts = [add_boxes("Tray_Base", boxes, material)]

    root = make_root("Tray")
    parent_parts(root, parts)
    return root, parts


def build_landing_board(landing, materials):
    material = materials["paint"]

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


def build_entrance_reducer(reducer, materials):
    """Galvanised comb strip: a top rail with evenly spaced slots beneath it."""
    material = materials["metal"]

    width = reducer["width"] * MM_TO_M
    height = reducer["height"] * MM_TO_M
    thickness = reducer["thickness"] * MM_TO_M
    slot_width = reducer["slotWidth"] * MM_TO_M
    slot_height = reducer["slotHeight"] * MM_TO_M
    slot_count = reducer["slotCount"]

    if slot_count < 1:
        raise ValueError("The entrance reducer needs at least one comb slot.")
    if slot_height <= 0 or slot_height >= height:
        raise ValueError("The comb slots must stay inside the reducer height.")

    tooth_count = slot_count + 1
    tooth_width = (width - slot_count * slot_width) / tooth_count
    if tooth_width <= 0:
        raise ValueError("The comb slots do not fit across the reducer width.")

    half_width = width / 2
    half_thickness = thickness / 2

    boxes = [
        (
            (-half_width, -half_thickness, slot_height),
            (half_width, half_thickness, height),
        )
    ]

    cursor = -half_width
    for index in range(tooth_count):
        boxes.append(
            (
                (cursor, -half_thickness, 0.0),
                (cursor + tooth_width, half_thickness, slot_height),
            )
        )
        cursor += tooth_width
        if index < slot_count:
            cursor += slot_width

    left_boxes, right_boxes = split_boxes_at_x(boxes)

    parts = [
        add_boxes("EntranceReducer_Left", left_boxes, material),
        add_boxes("EntranceReducer_Right", right_boxes, material),
    ]

    root = make_root("EntranceReducer")
    parent_parts(root, parts)
    return root, parts


def build_queen_excluder(excluder, materials):
    """Frameless galvanised bar grid: round wires welded to flat cross straps.

    The wires run front to back (along the 500 mm side, parallel to the frame
    top bars); the flat straps run across the box length (435 mm side), one on
    each edge and evenly spaced.
    """
    metal = materials["metal"]

    length = excluder["length"] * MM_TO_M
    width = excluder["width"] * MM_TO_M
    thickness = excluder["thickness"] * MM_TO_M
    wire_diameter = excluder["wireDiameter"] * MM_TO_M
    wire_pitch = excluder["wirePitch"] * MM_TO_M
    strap_count = excluder["strapCount"]
    strap_width = excluder["strapWidth"] * MM_TO_M
    strap_thickness = excluder["strapThickness"] * MM_TO_M

    if abs(wire_diameter + strap_thickness - thickness) > 1e-9:
        raise ValueError(
            "queenExcluder.thickness must equal wireDiameter + strapThickness."
        )
    if wire_pitch <= wire_diameter:
        raise ValueError("The queen excluder wires must not touch each other.")
    if strap_count < 2:
        raise ValueError("The queen excluder needs at least two straps.")
    if strap_width >= width:
        raise ValueError("The queen excluder straps must be narrower than the board.")

    half_length = length / 2
    half_width = width / 2

    strap_span = width - strap_width
    strap_spacing = strap_span / (strap_count - 1)
    straps = []
    for index in range(strap_count):
        centre = -strap_span / 2 + strap_spacing * index
        straps.append(
            (
                (-half_length, centre - strap_width / 2, 0.0),
                (half_length, centre + strap_width / 2, strap_thickness),
            )
        )

    wire_count = math.floor((length - wire_diameter) / wire_pitch) + 1
    first_wire = -((wire_count - 1) * wire_pitch) / 2
    wires = [
        (
            first_wire + index * wire_pitch,
            -half_width,
            half_width,
            strap_thickness + wire_diameter / 2,
            wire_diameter / 2,
        )
        for index in range(wire_count)
    ]

    parts = [
        add_boxes("QueenExcluder_Straps", straps, metal),
        add_wires("QueenExcluder_Wires", wires, metal),
    ]

    root = make_root("QueenExcluder")
    parent_parts(root, parts)
    return root, parts


def build_inner_cover(cover, materials):
    """Build the 75 mm tray: a board with a round feeder hole and a wooden rim."""
    material = materials["wood"]
    edge = materials["edge"]

    length = cover["length"] * MM_TO_M
    width = cover["width"] * MM_TO_M
    height = cover["height"] * MM_TO_M
    board_thickness = cover["boardThickness"] * MM_TO_M
    rim_width = cover["rimWidth"] * MM_TO_M
    hole_diameter = cover["holeDiameter"] * MM_TO_M

    half_length = length / 2
    half_width = width / 2
    half_hole = hole_diameter / 2

    if hole_diameter <= 0 or hole_diameter >= min(length, width):
        raise ValueError("The inner cover feeder hole must fit inside the board.")
    if board_thickness <= 0 or board_thickness >= height:
        raise ValueError("The inner cover board must be thinner than the tray.")
    if 2 * rim_width >= min(length, width):
        raise ValueError("The inner cover rim must be narrower than the tray.")

    board = add_box(
        "InnerCover_Board",
        (-half_length, -half_width, 0.0),
        (half_length, half_width, board_thickness),
        material,
        top_material=edge,
        edge_top_uvs=True,
    )
    cut_cylinder_hole(board, half_hole, board_thickness, (0.0, 0.0, board_thickness / 2))

    rim_bottom = board_thickness
    parts = [
        board,
        add_boxes(
            "InnerCover_Rim",
            [
                (
                    (-half_length, -half_width, rim_bottom),
                    (half_length, -half_width + rim_width, height),
                ),
                (
                    (-half_length, half_width - rim_width, rim_bottom),
                    (half_length, half_width, height),
                ),
                (
                    (-half_length, -half_width + rim_width, rim_bottom),
                    (-half_length + rim_width, half_width - rim_width, height),
                ),
                (
                    (half_length - rim_width, -half_width + rim_width, rim_bottom),
                    (half_length, half_width - rim_width, height),
                ),
            ],
            material,
            top_material=edge,
            edge_top_uvs=True,
        ),
    ]

    root = make_root("InnerCover")
    parent_parts(root, parts)
    return root, parts


def build_roof(roof, cover, materials):
    """Build the galvanised sheet folded over a wooden frame.

    The sheet covers the top and folds down into four skirts with a hemmed
    bottom edge and folded corners. The wooden frame sits under the sheet and
    is visible from below; its bottom rests on the inner cover, so the metal
    skirts reach down to the top of the super.
    """
    metal = materials["metal"]
    wood = materials["wood"]

    length = roof["length"] * MM_TO_M
    width = roof["width"] * MM_TO_M
    height = roof["height"] * MM_TO_M
    sheet_thickness = roof["sheetThickness"] * MM_TO_M
    hem_height = roof["hemHeight"] * MM_TO_M
    hem_depth = roof["hemDepth"] * MM_TO_M
    corner_fold_width = roof["cornerFoldWidth"] * MM_TO_M
    frame_width = roof["frameWidth"] * MM_TO_M
    frame_height = height - sheet_thickness - cover["height"] * MM_TO_M

    if sheet_thickness <= 0 or sheet_thickness >= height:
        raise ValueError("The roof sheet must be thinner than the roof height.")
    if frame_height <= 0:
        raise ValueError("The inner cover leaves no room for the roof frame.")
    if hem_height <= 0 or hem_height >= height - sheet_thickness:
        raise ValueError("The roof hem must fit on the skirt.")
    if corner_fold_width <= sheet_thickness or 2 * corner_fold_width >= min(length, width):
        raise ValueError("The roof corner folds do not fit.")
    if frame_width * 2 >= min(length, width):
        raise ValueError("The roof frame is wider than the roof.")

    half_length = length / 2
    half_width = width / 2
    skirt_top = height - sheet_thickness
    frame_bottom = skirt_top - frame_height
    frame_inset = sheet_thickness + hem_depth

    hem = [
        (
            (-half_length, -half_width + sheet_thickness, 0.0),
            (half_length, -half_width + sheet_thickness + hem_depth, hem_height),
        ),
        (
            (-half_length, half_width - sheet_thickness - hem_depth, 0.0),
            (half_length, half_width - sheet_thickness, hem_height),
        ),
        (
            (-half_length + sheet_thickness, -half_width + sheet_thickness, 0.0),
            (-half_length + sheet_thickness + hem_depth, half_width - sheet_thickness, hem_height),
        ),
        (
            (half_length - sheet_thickness - hem_depth, -half_width + sheet_thickness, 0.0),
            (half_length - sheet_thickness, half_width - sheet_thickness, hem_height),
        ),
    ]

    corner_folds = []
    for x_sign in (-1, 1):
        for y_sign in (-1, 1):
            if x_sign > 0:
                x_range = (half_length - corner_fold_width, half_length)
            else:
                x_range = (-half_length, -half_length + corner_fold_width)
            if y_sign > 0:
                y_range = (half_width - corner_fold_width, half_width)
            else:
                y_range = (-half_width, -half_width + corner_fold_width)
            corner_folds.append(
                ((x_range[0], y_range[0], 0.0), (x_range[1], y_range[1], skirt_top))
            )

    frame_outer_length = half_length - frame_inset
    frame_outer_width = half_width - frame_inset
    frame = [
        (
            (-frame_outer_length, -frame_outer_width, frame_bottom),
            (frame_outer_length, -frame_outer_width + frame_width, skirt_top),
        ),
        (
            (-frame_outer_length, frame_outer_width - frame_width, frame_bottom),
            (frame_outer_length, frame_outer_width, skirt_top),
        ),
        (
            (-frame_outer_length, -frame_outer_width + frame_width, frame_bottom),
            (-frame_outer_length + frame_width, frame_outer_width - frame_width, skirt_top),
        ),
        (
            (frame_outer_length - frame_width, -frame_outer_width + frame_width, frame_bottom),
            (frame_outer_length, frame_outer_width - frame_width, skirt_top),
        ),
    ]

    parts = [
        add_box(
            "Roof_Top",
            (-half_length, -half_width, skirt_top),
            (half_length, half_width, height),
            metal,
        ),
        add_box(
            "Roof_SkirtFront",
            (-half_length, -half_width, 0.0),
            (half_length, -half_width + sheet_thickness, skirt_top),
            metal,
        ),
        add_box(
            "Roof_SkirtBack",
            (-half_length, half_width - sheet_thickness, 0.0),
            (half_length, half_width, skirt_top),
            metal,
        ),
        add_box(
            "Roof_SkirtLeft",
            (-half_length, -half_width + sheet_thickness, 0.0),
            (-half_length + sheet_thickness, half_width - sheet_thickness, skirt_top),
            metal,
        ),
        add_box(
            "Roof_SkirtRight",
            (half_length - sheet_thickness, -half_width + sheet_thickness, 0.0),
            (half_length, half_width - sheet_thickness, skirt_top),
            metal,
        ),
        add_boxes("Roof_Hem", hem, metal),
        add_boxes("Roof_CornerFolds", corner_folds, metal),
        add_boxes("Roof_Frame", frame, wood),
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
        export_image_format="NONE",
    )
    print(f"Wrote {output_path}")
    return output_path


def generate_model(file_name, builder, *args):
    clear_scene()
    root, parts = builder(*args, create_materials())
    return export_glb(file_name, root, parts)


def main():
    dimensions = load_dimensions()
    if dimensions.get("units") != "millimetres":
        raise ValueError('dimensions.json must use "millimetres".')

    texture_directory = tempfile.mkdtemp(prefix=".bees-textures-", dir=repo_root())
    try:
        generate_texture_sets(texture_directory)
        box = dimensions["broodBox"]
        brood_frame = dimensions["broodFrame"]
        board = dimensions["bottomBoard"]
        reducer = dimensions["entranceReducer"]
        canopy = dimensions["entranceCanopy"]
        rest = dimensions["frameRest"]
        super_box = dimensions["superBox"]
        super_frame = dimensions["superFrame"]
        hardware = dimensions["hardware"]
        inner_cover = dimensions["innerCover"]
        rack = dimensions["frameRack"]

        generate_model(
            BROOD_BOX_FILE,
            build_brood_box,
            box,
            brood_frame,
            rest,
            hardware,
            canopy,
            board,
        )
        generate_model(BROOD_FRAME_FILE, build_brood_frame, brood_frame, box)
        generate_model(
            BOTTOM_BOARD_FILE,
            build_bottom_board,
            board,
            reducer,
            dimensions["landingBoard"],
            hardware,
        )
        generate_model(TRAY_FILE, build_tray, board)
        generate_model(
            LANDING_BOARD_FILE,
            build_landing_board,
            dimensions["landingBoard"],
        )
        generate_model(
            ENTRANCE_REDUCER_FILE,
            build_entrance_reducer,
            reducer,
        )
        generate_model(
            QUEEN_EXCLUDER_FILE,
            build_queen_excluder,
            dimensions["queenExcluder"],
        )
        generate_model(
            SUPER_BOX_FILE,
            build_super_box,
            super_box,
            super_frame,
            rest,
            hardware,
        )
        generate_model(
            SUPER_FRAME_FILE,
            build_super_frame,
            super_frame,
            super_box,
        )
        generate_model(INNER_COVER_FILE, build_inner_cover, inner_cover)
        generate_model(
            ROOF_FILE,
            build_roof,
            dimensions["roof"],
            inner_cover,
        )
        generate_model(
            FRAME_RACK_FILE,
            build_frame_rack,
            rack,
            brood_frame,
            box,
            super_box,
        )
        generate_model(WORKER_BEE_FILE, build_worker_bee, dimensions["workerBee"])
    finally:
        shutil.rmtree(texture_directory, ignore_errors=True)


if __name__ == "__main__":
    main()
