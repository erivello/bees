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
  - ``WorkerBee_Abdomen``   teardrop abdomen, its bands painted in the texture
  - ``WorkerBee_Thorax``    hairy thorax
  - ``WorkerBee_Head``      head with its two compound eyes
  - ``WorkerBee_Legs``      six legs bent at the joints
  - ``WorkerBee_Antennae``  two elbowed antennae
  - ``WorkerBee_ContactShadow`` soft shadow on the comb (sheer material)
  - ``WorkerBee_Fur``       hair fringe around the thorax (sheer material)
  - ``WorkerBee_Wings``     folded fore and hind wings (sheer material)

Drone bee — ``public/models/drone-bee.glb``:
  - ``DroneBee``            root node, feet on the comb at the origin
  - ``DroneBee_Abdomen``    broad abdomen with a blunt, rounded tip
  - ``DroneBee_Thorax``     broad, densely haired thorax
  - ``DroneBee_Head``       skull between the eyes
  - ``DroneBee_Eyes``       two huge compound eyes that meet on top of the head
  - ``DroneBee_Legs``       six legs bent at the joints, without pollen baskets
  - ``DroneBee_Antennae``   two elbowed antennae
  - ``DroneBee_ContactShadow`` soft shadow on the comb (sheer material)
  - ``DroneBee_Fur``        hair fringe around the thorax (sheer material)
  - ``DroneBee_Wings``      long folded wings down to the abdomen's tip (sheer)

Queen bee — ``public/models/queen-bee.glb``:
  - ``QueenBee``            root node, feet on the comb at the origin
  - ``QueenBee_Abdomen``    long abdomen tapering to a point
  - ``QueenBee_Thorax``     dark, nearly bald thorax
  - ``QueenBee_Head``       small head with its eyes in the texture
  - ``QueenBee_Mark``       dot of white paint on the thorax, tinted by the app
  - ``QueenBee_Legs``       six long legs, without pollen baskets
  - ``QueenBee_Antennae``   two elbowed antennae
  - ``QueenBee_ContactShadow`` soft shadow on the comb (sheer material)
  - ``QueenBee_Fur``        thin hair fringe around the thorax (sheer material)
  - ``QueenBee_Wings``      folded wings that leave the abdomen's end bare (sheer)

Keep these names stable: the app loads the model by file and looks up the root
node by name.
"""

import functools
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
    "worker-bee": 57,
    "drone-bee": 71,
    "queen-bee": 83,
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
DRONE_BEE_FILE = "drone-bee.glb"
QUEEN_BEE_FILE = "queen-bee.glb"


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


# Where each part of a bee sits in its texture set, as (left, top, right,
# bottom) fractions of the image. The mesh and the baked maps share this table,
# so the bands, hairs and wing veins always land on the right geometry.
BEE_ATLAS = {
    "abdomen": (0.0, 0.0, 0.5, 0.5),
    "thorax": (0.5, 0.0, 1.0, 0.25),
    "head": (0.5, 0.25, 0.75, 0.5),
    "leg": (0.75, 0.25, 0.875, 0.5),
    # Only for bees whose eyes are geometry of their own, like the drone.
    "eye": (0.875, 0.25, 1.0, 0.5),
    "foreWing": (0.0, 0.5, 0.625, 0.75),
    "hindWing": (0.0, 0.75, 0.5, 1.0),
    "fur": (0.625, 0.5, 1.0, 0.75),
    # Only for the queen: the dot of paint on her thorax.
    "mark": (0.5, 0.75, 0.75, 1.0),
    "contactShadow": (0.75, 0.75, 1.0, 1.0),
}
# Keeps the mapped area off the region's border, so mipmaps do not bleed.
BEE_ATLAS_PADDING = 0.012


def bee_atlas_uv(region, across, along):
    """Image coordinates of a point given as fractions of an atlas region."""
    left, top, right, bottom = BEE_ATLAS[region]
    pad = BEE_ATLAS_PADDING
    return (
        left + pad + across * (right - left - 2 * pad),
        top + pad + along * (bottom - top - 2 * pad),
    )


def smoothstep(low, high, value):
    ramp = np.clip((value - low) / (high - low), 0.0, 1.0)
    return ramp * ramp * (3 - 2 * ramp)


def blend(base, colour, amount):
    """Mix a colour into an image by a 0..1 mask."""
    amount = np.asarray(amount)[..., None]
    return base * (1 - amount) + np.asarray(colour) * amount


# sRGB colours of the worker, tuned on the Italian honey bee (Apis mellifera
# ligustica): amber first tergites, dark brown behind, tan hair.
BEE_AMBER = (0.62, 0.41, 0.19)
BEE_BROWN = (0.30, 0.17, 0.08)
BEE_BLACK = (0.15, 0.10, 0.07)
BEE_HAIR = (0.72, 0.58, 0.37)
# Thorax hair is browner than the pale bands of the abdomen.
BEE_THORAX_HAIR = (0.60, 0.44, 0.25)
BEE_BELLY = (0.55, 0.37, 0.18)
# Where each of the six visible tergites ends along the abdomen, and how much of
# its rear is dark: the bands widen towards the sting.
TERGITE_ENDS = (0.17, 0.35, 0.53, 0.70, 0.85, 1.0)

# What tells one kind of bee from another in its texture: where each plate turns
# dark, how amber it is, the hair colours, how far the tip of the abdomen is
# covered in hair and whether the eyes are painted on the head. The last group is
# the same for worker and drone: the plate colours, how strong the pale bands are,
# how much hair covers the thorax, the leg colours, how
# clouded the wings are and the mark of the queen.
COMMON_LOOK = {
    "amber": BEE_AMBER,
    "brown": BEE_BROWN,
    "dark": BEE_BLACK,
    "belly": BEE_BELLY,
    "band_strength": 1.0,
    "thorax_cover": 1.0,
    "thorax_roughness": 0.95,
    "fringe_cover": 1.0,
    "leg_root": tuple(channel * 1.3 for channel in BEE_BLACK),
    "leg_tip": (0.40, 0.23, 0.10),
    "wing_film": 1.0,
    "mark": False,
}
WORKER_LOOK = {
    **COMMON_LOOK,
    "tergite_dark_from": (0.80, 0.66, 0.55, 0.26, 0.16, 0.0),
    "tergite_amber": (0.75, 1.0, 0.92, 0.55, 0.30, 0.0),
    "band_hair": BEE_HAIR,
    "thorax_hair": BEE_THORAX_HAIR,
    "tail_hair": 0.0,
    "painted_eyes": True,
}
# The drone is darker, with narrower amber bands, greyer and denser hair and a
# hairy tip where the worker has her sting.
DRONE_LOOK = {
    **COMMON_LOOK,
    "tergite_dark_from": (0.62, 0.50, 0.44, 0.34, 0.22, 0.0),
    "tergite_amber": (0.50, 0.80, 0.68, 0.42, 0.25, 0.05),
    "band_hair": (0.66, 0.55, 0.38),
    "thorax_hair": (0.58, 0.47, 0.31),
    "tail_hair": 0.75,
    "painted_eyes": False,
}
# The queen is sleek and reddish: long warm plates with narrow dark rims, hardly
# any bands of hair, a dark and nearly bald thorax and chestnut legs.
QUEEN_LOOK = {
    **COMMON_LOOK,
    "tergite_dark_from": (0.86, 0.80, 0.77, 0.74, 0.68, 0.55),
    "tergite_amber": (0.35, 0.80, 0.90, 0.72, 0.50, 0.30),
    "band_hair": (0.66, 0.50, 0.30),
    "thorax_hair": (0.42, 0.29, 0.16),
    "tail_hair": 0.0,
    "painted_eyes": True,
    "amber": (0.60, 0.33, 0.13),
    "brown": (0.35, 0.17, 0.07),
    "dark": (0.17, 0.09, 0.05),
    "belly": (0.58, 0.34, 0.15),
    "band_strength": 0.22,
    "thorax_cover": 0.45,
    "thorax_roughness": 0.62,
    "fringe_cover": 0.35,
    "leg_root": (0.30, 0.15, 0.06),
    "leg_tip": (0.56, 0.31, 0.13),
    "wing_film": 0.55,
    "mark": True,
}
EYE_COLOUR = (0.09, 0.06, 0.05)
# Large facets on top of a drone's eye look browner than the small ones below.
DRONE_EYE_TOP = (0.14, 0.085, 0.06)


# The eyes on the head's wrap: how far from the middle of the face, how wide and
# how high up, as fractions of the turn and of the head's height.
EYE_AROUND = 0.165
EYE_HALF_WIDTH = 0.092
EYE_ALONG = 0.37
EYE_HALF_HEIGHT = 0.30


def region_grid(size, region):
    """Pixel slices of an atlas region and its padded 0..1 coordinates."""
    left, top, right, bottom = (int(round(edge * size)) for edge in BEE_ATLAS[region])
    pad = BEE_ATLAS_PADDING
    x0, y0, x1, y1 = BEE_ATLAS[region]
    columns = ((np.arange(left, right) + 0.5) / size - x0 - pad) / (x1 - x0 - 2 * pad)
    rows = ((np.arange(top, bottom) + 0.5) / size - y0 - pad) / (y1 - y0 - 2 * pad)
    across, along = np.meshgrid(np.clip(columns, 0, 1), np.clip(rows, 0, 1))
    return (slice(top, bottom), slice(left, right)), across, along


def polyline_distance(x, y, points, aspect):
    """Distance from every pixel to a polyline, in units of the wing length."""
    nearest = np.full(x.shape, np.inf)
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        dx, dy = bx - ax, (by - ay) * aspect
        px, py = x - ax, (y - ay) * aspect
        t = np.clip((px * dx + py * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
        nearest = np.minimum(nearest, np.hypot(px - t * dx, py - t * dy))
    return nearest


# Wing outlines and veins as (along, across): along runs from the root to the
# tip, across from the leading to the trailing edge.
FORE_WING = {
    "aspect": 0.34,
    "leading": ((0, 0.40), (0.08, 0.24), (0.3, 0.11), (0.6, 0.03), (0.8, 0.04), (0.93, 0.17), (1, 0.45)),
    "trailing": ((0, 0.52), (0.1, 0.60), (0.3, 0.76), (0.5, 0.92), (0.66, 0.98), (0.82, 0.92), (0.94, 0.74), (1, 0.45)),
    "veins": (
        ((0.0, 0.44), (0.3, 0.17), (0.6, 0.09), (0.8, 0.10)),
        ((0.0, 0.47), (0.25, 0.34), (0.45, 0.32), (0.62, 0.30), (0.80, 0.12)),
        ((0.0, 0.49), (0.25, 0.50), (0.42, 0.60), (0.60, 0.66), (0.72, 0.70)),
        ((0.02, 0.51), (0.25, 0.66), (0.45, 0.84)),
        ((0.28, 0.35), (0.30, 0.52)),
        ((0.42, 0.33), (0.40, 0.58), (0.45, 0.84)),
        ((0.53, 0.31), (0.58, 0.50), (0.60, 0.66)),
        ((0.64, 0.28), (0.70, 0.48), (0.72, 0.70)),
        ((0.58, 0.50), (0.70, 0.48), (0.80, 0.52)),
        ((0.60, 0.66), (0.66, 0.90)),
    ),
}
HIND_WING = {
    "aspect": 0.30,
    "leading": ((0, 0.38), (0.15, 0.20), (0.5, 0.08), (0.8, 0.14), (0.94, 0.30), (1, 0.50)),
    "trailing": ((0, 0.52), (0.12, 0.70), (0.35, 0.94), (0.6, 0.95), (0.85, 0.80), (1, 0.50)),
    "veins": (
        ((0.0, 0.43), (0.3, 0.20), (0.62, 0.14)),
        ((0.0, 0.46), (0.3, 0.42), (0.6, 0.40), (0.85, 0.36)),
        ((0.0, 0.49), (0.28, 0.62), (0.55, 0.78)),
        ((0.34, 0.42), (0.36, 0.67)),
    ),
}


def wing_layers(x, y, wing):
    """Membrane coverage and vein strength of a wing."""
    leading = np.interp(x, *zip(*wing["leading"]))
    trailing = np.interp(x, *zip(*wing["trailing"]))
    edge = np.minimum(y - leading, trailing - y) * wing["aspect"]
    inside = smoothstep(0.0, 0.006, edge)
    veins = np.zeros_like(x)
    for index, vein in enumerate(wing["veins"]):
        thick = 0.0060 if index < 2 else 0.0038
        distance = polyline_distance(x, y, vein, wing["aspect"])
        veins = np.maximum(veins, 1 - smoothstep(thick * 0.5, thick * 1.5, distance))
    # The leading edge is the stiffest vein; the root is darker and tougher.
    rim = 1 - smoothstep(0.005, 0.012, (y - leading) * wing["aspect"])
    veins = np.maximum(veins, rim * (x < 0.85))
    veins = np.maximum(veins, 1 - smoothstep(0.02, 0.10, x))
    return inside, veins * inside


def bee_texture_maps(size, seed, look):
    """One bee's atlas: banded abdomen, hair, eyes, legs and veined wings.

    The base colour carries an alpha channel for the sheer material (wings, hair
    fringe and contact shadow); the opaque body ignores it.
    """
    colour = np.ones((size, size, 3)) * np.array(BEE_BROWN)
    alpha = np.ones((size, size))
    height = np.full((size, size), 0.5)
    roughness = np.full((size, size), 0.6)
    occlusion = np.ones((size, size))

    fine = fft_noise(size, 1.0, 1.0, seed + 1)
    blotches = fft_noise(size, 14, 14, seed + 2)
    # Hair: thin strokes, long down the image.
    hair = fft_noise(size, 0.8, 9.0, seed + 3)
    hair = np.clip((hair - 0.5) * 2.0 + 0.5, 0, 1)

    # Abdomen: overlapping tergites painted and pressed into the surface.
    area, around, along = region_grid(size, "abdomen")
    dorsal = (1 - np.cos(2 * math.pi * around)) / 2
    along = np.clip(along + (blotches[area] - 0.5) * 0.02, 0, 0.9999)
    skin = np.ones((*along.shape, 3)) * np.array(BEE_BLACK)
    step = np.zeros_like(along)
    fringe = np.zeros_like(along)
    start = 0.0
    for index, end in enumerate(TERGITE_ENDS):
        here = (along >= start) & (along < end)
        local = np.where(here, (along - start) / (end - start), 0)
        dark_from = look["tergite_dark_from"][index]
        dark = smoothstep(dark_from - 0.10, dark_from + 0.10, local)
        plate = blend(
            np.ones_like(skin) * np.array(look["amber"]),
            look["brown"],
            np.full_like(local, 1 - look["tergite_amber"][index]),
        )
        plate = blend(plate, look["dark"], dark)
        skin = np.where(here[..., None], plate, skin)
        step = np.where(here, local, step)
        if index > 0:
            # A band of pale hair covers the front of each plate.
            band = 1 - smoothstep(0.14, 0.42, local)
            strands = band * (0.35 + 0.65 * hair[area]) * look["band_strength"]
            fringe = np.where(here, strands, fringe)
        start = end
    belly = 1 - smoothstep(0.10, 0.30, dorsal)
    skin = blend(skin, look["belly"], belly * 0.75 * (1 - smoothstep(0.72, 1.0, step)))
    skin = blend(skin, look["band_hair"], fringe * (0.72 - 0.35 * belly))
    # Hair hangs from the thorax over the first plate, in uneven strands.
    ragged = 1 - smoothstep(0.04, 0.13, along + (hair[area] - 0.5) * 0.14)
    skin = blend(skin, look["thorax_hair"], ragged * 0.9)
    if look["tail_hair"] > 0:
        tuft = smoothstep(0.80, 0.98, along + (hair[area] - 0.5) * 0.20)
        skin = blend(skin, look["thorax_hair"], tuft * look["tail_hair"] * hair[area])
    colour[area] = skin * (0.90 + 0.20 * fine[area])[..., None]
    height[area] = 0.35 + 0.5 * step**2 + fringe * 0.10 * hair[area]
    roughness[area] = 0.36 + 0.45 * fringe + 0.08 * fine[area]
    occlusion[area] = (0.72 + 0.28 * smoothstep(0.0, 0.14, step)) * (
        0.55 + 0.45 * smoothstep(0.0, 0.45, dorsal)
    )

    # Thorax: dense tan hair, darker and barer on the middle of the back.
    area, around, along = region_grid(size, "thorax")
    dorsal = (1 - np.cos(2 * math.pi * around)) / 2
    fur = np.ones((*along.shape, 3)) * np.array(BEE_BROWN)
    bare = smoothstep(0.90, 1.0, dorsal) * (1 - np.abs(along - 0.5) * 1.6).clip(0, 1)
    cover = np.clip(0.58 + 0.38 * hair[area] - 0.35 * bare, 0, 1)
    fur = blend(fur, look["thorax_hair"], cover * look["thorax_cover"])
    colour[area] = fur * (0.80 + 0.30 * blotches[area])[..., None]
    height[area] = 0.25 + 0.6 * hair[area]
    roughness[area] = look["thorax_roughness"]
    ends = smoothstep(0.0, 0.14, along) * (1 - smoothstep(0.86, 1.0, along))
    colour[area] *= (0.70 + 0.30 * ends)[..., None]
    occlusion[area] = 0.45 + 0.55 * smoothstep(0.0, 0.5, dorsal)

    # Head: brown, furry on the crown and between the eyes. The compound eyes
    # are long dark ovals set flush into its sides, unless they are geometry.
    area, around, along = region_grid(size, "head")
    front = (1 - np.cos(2 * math.pi * around)) / 2
    face = np.ones((*along.shape, 3)) * np.array(BEE_BLACK) * 1.7
    furry = 1 - smoothstep(0.66, 0.92, along) * smoothstep(0.2, 0.6, front)
    face = blend(face, look["band_hair"], furry * (0.30 + 0.45 * hair[area]))
    from_side = np.abs(np.abs(around - 0.5) - EYE_AROUND)
    oval = np.hypot(from_side / EYE_HALF_WIDTH, (along - EYE_ALONG) / EYE_HALF_HEIGHT)
    eye = (1 - smoothstep(0.92, 1.04, oval)) * (1.0 if look["painted_eyes"] else 0.0)
    colour[area] = blend(face, EYE_COLOUR, eye)
    height[area] = (0.4 + 0.3 * furry * hair[area]) * (1 - eye) + 0.62 * eye
    roughness[area] = (0.5 + 0.4 * furry) * (1 - eye) + 0.26 * eye
    occlusion[area] = 0.65 + 0.35 * smoothstep(0.0, 0.5, front)

    if not look["painted_eyes"]:
        # Eyes of their own: glossy, browner on top, pitted by fine facets.
        area, _, along = region_grid(size, "eye")
        lens = np.ones((*along.shape, 3)) * np.array(EYE_COLOUR)
        lens = blend(lens, DRONE_EYE_TOP, 1 - smoothstep(0.05, 0.60, along))
        colour[area] = lens * (0.85 + 0.30 * fine[area])[..., None]
        height[area] = 0.5 + 0.04 * fine[area]
        roughness[area] = 0.24 + 0.08 * fine[area]
        occlusion[area] = 1.0 - 0.25 * smoothstep(0.6, 1.0, along)

    # Legs and antennae: dark at the thigh, browner towards the foot.
    area, _, along = region_grid(size, "leg")
    limb = np.ones((*along.shape, 3)) * np.array(look["leg_root"])
    limb = blend(limb, look["leg_tip"], smoothstep(0.45, 0.9, along) * 0.8)
    limb = blend(limb, look["band_hair"], hair[area] * 0.22 * (1 - along))
    colour[area] = limb
    height[area] = 0.4 + 0.2 * hair[area]
    roughness[area] = 0.5

    # Wings: a clear smoky membrane with brown veins.
    for region, wing in (("foreWing", FORE_WING), ("hindWing", HIND_WING)):
        area, along, across = region_grid(size, region)
        inside, veins = wing_layers(along, across, wing)
        membrane = np.ones((*along.shape, 3)) * np.array((0.76, 0.66, 0.48))
        colour[area] = blend(membrane, (0.24, 0.14, 0.07), veins)
        # The hind wing lies under the fore wing: thinner, so the bands stay readable.
        film = 0.18 if region == "foreWing" else 0.08
        alpha[area] = inside * ((film + 0.08 * blotches[area]) * look["wing_film"] + 0.50 * veins)
        height[area] = 0.5 + 0.3 * veins
        roughness[area] = 0.28 + 0.3 * veins

    # Hair fringe: loose strands with gaps, thinning towards both ends.
    area, around, along = region_grid(size, "fur")
    dorsal = (1 - np.cos(2 * math.pi * around)) / 2
    strands = fft_noise(size, 0.9, 6.0, seed + 4)[area]
    ragged = along + (strands - 0.5) * 0.35
    ends = smoothstep(0.04, 0.20, ragged) * (1 - smoothstep(0.86, 1.0, ragged))
    colour[area] = np.array(look["thorax_hair"]) * (0.95 + 0.3 * fine[area])[..., None]
    alpha[area] = (
        smoothstep(0.42, 0.62, strands) * 0.85 * ends * smoothstep(0.15, 0.4, dorsal)
    ) * look["fringe_cover"]
    roughness[area] = 1.0

    # Contact shadow: a soft dark oval.
    area, across, along = region_grid(size, "contactShadow")
    distance = np.hypot((across - 0.5) * 2, (along - 0.5) * 2)
    colour[area] = np.array((0.05, 0.03, 0.02))
    alpha[area] = 0.55 * (1 - smoothstep(0.15, 0.95, distance))
    roughness[area] = 1.0

    if look["mark"]:
        # White paint, a little uneven: the app tints it by her year of birth.
        area, across, along = region_grid(size, "mark")
        distance = np.hypot((across - 0.5) * 2, (along - 0.5) * 2)
        paint = (0.90 + 0.10 * blotches[area]) * (1 - 0.25 * smoothstep(0.80, 1.0, distance))
        colour[area] = paint[..., None]
        height[area] = 0.5 + 0.06 * blotches[area]
        roughness[area] = 0.42 + 0.10 * fine[area]

    basecolor = np.concatenate(
        (np.clip(colour, 0.0, 1.0), np.clip(alpha, 0.0, 1.0)[..., None]), axis=-1
    )
    return {
        "basecolor": basecolor,
        "normal": normal_map_from_height(height, 2.2),
        "roughness": np.clip(roughness, 0.05, 1.0),
        "ao": np.clip(occlusion, 0.0, 1.0),
    }


TEXTURE_SET_GENERATORS = {
    "hive-wood": wood_texture_maps,
    "hive-wax-propolis": edge_texture_maps,
    "hive-metal": metal_texture_maps,
    "hive-paint": painted_texture_maps,
    "worker-bee": functools.partial(bee_texture_maps, look=WORKER_LOOK),
    "drone-bee": functools.partial(bee_texture_maps, look=DRONE_LOOK),
    "queen-bee": functools.partial(bee_texture_maps, look=QUEEN_LOOK),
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
    """Write an RGB or RGBA 8-bit PNG without Blender's colour management in the way."""
    if image.ndim == 2:
        image = np.repeat(image[..., None], 3, axis=2)
    data = np.clip(np.rint(image * 255.0), 0, 255).astype(np.uint8)
    height, width, channels = data.shape
    colour_type = 6 if channels == 4 else 2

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

    header = struct.pack(">IIBBBBB", width, height, 8, colour_type, 0, 0, 0)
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


# The bees are built in final glTF coordinates (X across the body, Y up,
# Z towards the head) and converted to Blender's Z-up space on the way out.
def final_point_to_blender(point):
    x, y, z = point
    return (x, -z, y)


def loft_piece(rings, segments, region, start_pole=None, end_pole=None):
    """A smooth closed skin through elliptical rings, wrapped in one region.

    Each ring is ``(centre, side, up, down, along)``: the half width along
    ``side`` and two half heights along ``up`` and against it (vectors), so a
    section can be flatter below than above. The seam runs along the underside.
    A pole is ``(point, along)`` and closes an end.
    """
    vertices = []
    faces = []
    uvs = []

    for centre, side, up, down, _ in rings:
        for index in range(segments):
            angle = 2 * math.pi * index / segments
            lift = -math.cos(angle)
            vertical = up if lift > 0 else down
            vertices.append(
                tuple(
                    centre[axis]
                    + side[axis] * math.sin(angle)
                    + vertical[axis] * lift
                    for axis in range(3)
                )
            )

    for ring in range(len(rings) - 1):
        for index in range(segments):
            following = (index + 1) % segments
            here = ring * segments
            ahead = here + segments
            faces.append(
                (here + index, here + following, ahead + following, ahead + index)
            )
            left = index / segments
            right = (index + 1) / segments
            near = rings[ring][4]
            far = rings[ring + 1][4]
            uvs.append(
                [
                    bee_atlas_uv(region, left, near),
                    bee_atlas_uv(region, right, near),
                    bee_atlas_uv(region, right, far),
                    bee_atlas_uv(region, left, far),
                ]
            )

    for pole, ring in ((start_pole, 0), (end_pole, len(rings) - 1)):
        if pole is None:
            continue
        point, along = pole
        tip = len(vertices)
        vertices.append(point)
        for index in range(segments):
            base = ring * segments
            faces.append((base + index, base + (index + 1) % segments, tip))
            uvs.append(
                [
                    bee_atlas_uv(region, index / segments, rings[ring][4]),
                    bee_atlas_uv(region, (index + 1) / segments, rings[ring][4]),
                    # One shared texel: the tip stays a single vertex.
                    bee_atlas_uv(region, 0.5, along),
                ]
            )

    return {"vertices": vertices, "faces": faces, "uvs": uvs}


def body_ring(half_width, up, down, y, z, along):
    """A ring standing across the body axis, for `loft_piece`."""
    return ((0, y, z), (half_width, 0, 0), (0, up, 0), (0, down, 0), along)


def limb_piece(joints, sides=3):
    """A bent limb: one tapering tube through joints ``(point, width, height)``.

    The rings are shared at the joints, so the limb bends without gaps. The
    texture runs from the body to the tip and does not wrap round, which avoids
    a seam and its extra vertices.
    """
    points = [np.array(point, dtype=float) for point, _, _ in joints]
    lengths = [0.0]
    for before, after in zip(points, points[1:]):
        lengths.append(lengths[-1] + float(np.linalg.norm(after - before)))

    vertices = []
    faces = []
    uvs = []
    for index, (_, width, height) in enumerate(joints):
        before = points[max(0, index - 1)]
        after = points[min(len(points) - 1, index + 1)]
        direction = (after - before) / np.linalg.norm(after - before)
        side = np.cross(direction, (0.0, 1.0, 0.0))
        side /= np.linalg.norm(side)
        up = np.cross(side, direction)
        for corner in range(sides):
            angle = 2 * math.pi * corner / sides + math.pi / 2
            vertices.append(
                tuple(
                    points[index]
                    + side * math.cos(angle) * width
                    + up * math.sin(angle) * height
                )
            )

    def corner_uv(ring, corner):
        return bee_atlas_uv("leg", corner / max(1, sides - 1), lengths[ring] / lengths[-1])

    for ring in range(len(joints) - 1):
        for corner in range(sides):
            following = (corner + 1) % sides
            here = ring * sides
            ahead = here + sides
            faces.append(
                (here + corner, here + following, ahead + following, ahead + corner)
            )
            uvs.append(
                [
                    corner_uv(ring, corner),
                    corner_uv(ring, following),
                    corner_uv(ring + 1, following),
                    corner_uv(ring + 1, corner),
                ]
            )
    return {"vertices": vertices, "faces": faces, "uvs": uvs}


def sheet_piece(stations, region):
    """A thin sheet through ``(points, along)`` stations.

    Each station lists the same number of points, evenly spread over the texture
    from the leading to the trailing edge.
    """
    across = len(stations[0][0])
    vertices = [point for points, _ in stations for point in points]
    faces = []
    uvs = []
    for index in range(len(stations) - 1):
        near = stations[index][1]
        far = stations[index + 1][1]
        for column in range(across - 1):
            base = index * across + column
            left = column / (across - 1)
            right = (column + 1) / (across - 1)
            faces.append((base, base + 1, base + across + 1, base + across))
            uvs.append(
                [
                    bee_atlas_uv(region, near, left),
                    bee_atlas_uv(region, near, right),
                    bee_atlas_uv(region, far, right),
                    bee_atlas_uv(region, far, left),
                ]
            )
    return {"vertices": vertices, "faces": faces, "uvs": uvs}


def dome_piece(radius, surface_height, centre_z, region, segments=16):
    """A drop of paint lying on the back: a low dome whose rim sinks into it.

    `surface_height` gives the back under a point, so the dome follows its curve.
    """
    # Radius and height over the back, from the middle outwards.
    profile = ((0.55, 0.18), (0.94, 0.12), (1.0, -0.25))
    vertices = [(0.0, surface_height(0.0, centre_z) + 0.20, centre_z)]
    flat = [(0.5, 0.5)]
    for share, lift in profile:
        for index in range(segments):
            angle = 2 * math.pi * index / segments
            x = math.cos(angle) * share * radius
            z = centre_z - math.sin(angle) * share * radius
            vertices.append((x, surface_height(x, z) + lift, z))
            flat.append((0.5 + math.cos(angle) * share / 2, 0.5 - math.sin(angle) * share / 2))
    faces = [(0, 1 + index, 1 + (index + 1) % segments) for index in range(segments)]
    for ring in range(len(profile) - 1):
        inner = 1 + ring * segments
        outer = inner + segments
        for index in range(segments):
            following = (index + 1) % segments
            faces.append(
                (inner + index, outer + index, outer + following, inner + following)
            )
    uvs = [[bee_atlas_uv(region, *flat[corner]) for corner in face] for face in faces]
    return {"vertices": vertices, "faces": faces, "uvs": uvs}


def rest_sheet_on(points, across, surface_height, clearance):
    """Raise a grid of points until its triangles clear the surface below.

    Checks points all over every triangle, for both ways of splitting a quad,
    because a flat triangle between two raised corners can still cut through a
    rounded back.
    """
    points = [list(point) for point in points]
    quads = [
        (row * across + column, row * across + column + 1)
        for row in range(len(points) // across - 1)
        for column in range(across - 1)
    ]
    triangles = []
    for a, b in quads:
        c, d = b + across, a + across
        triangles += [(a, b, c), (a, c, d), (a, b, d), (b, c, d)]
    steps = 10
    weights = [
        (i / steps, j / steps, 1 - (i + j) / steps)
        for i in range(steps + 1)
        for j in range(steps + 1 - i)
    ]
    for _ in range(200):
        lifts = [0.0] * len(points)
        for triangle in triangles:
            for weight in weights:
                x, y, z = (
                    sum(w * points[corner][axis] for w, corner in zip(weight, triangle))
                    for axis in range(3)
                )
                missing = surface_height(x, z) + clearance - y
                if missing > 1e-4:
                    for w, corner in zip(weight, triangle):
                        lifts[corner] = max(lifts[corner], missing * w)
        if max(lifts) == 0.0:
            break
        for point, lift in zip(points, lifts):
            point[1] += lift
    return [tuple(point) for point in points]


def mirrored_piece(piece):
    """The same piece on the other side of the body."""
    return {
        "vertices": [(-x, y, z) for x, y, z in piece["vertices"]],
        "faces": [tuple(reversed(face)) for face in piece["faces"]],
        "uvs": [list(reversed(face_uvs_)) for face_uvs_ in piece["uvs"]],
    }


def add_bee_part(name, pieces, material, root, closed=True):
    """One mesh node of the bee, made of pieces in millimetres."""
    vertices = []
    faces = []
    uvs = []
    for piece in pieces:
        base = len(vertices)
        vertices.extend(
            final_point_to_blender([value * MM_TO_M for value in point])
            for point in piece["vertices"]
        )
        faces.extend(tuple(base + index for index in face) for face in piece["faces"])
        uvs.extend(piece["uvs"])

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    layer = mesh.uv_layers.new(name="UVMap")
    for polygon, corners in zip(mesh.polygons, uvs):
        polygon.use_smooth = True
        for loop, (u, v) in zip(polygon.loop_indices, corners):
            # Blender's V runs upwards, the image rows downwards.
            layer.data[loop].uv = (u, 1.0 - v)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    if closed:
        recalc_face_normals(obj)
    obj.parent = root
    return obj


# Shape of each bee, as fractions of the measures in shared/dimensions.json.
#
# - ``abdomen``: sections from the waist to the tip, as position along the
#   abdomen, half width and half height as fractions of the widest section.
# - ``droop``: how much the abdomen sinks towards its tip.
# - ``thorax``: sections from the waist to the neck.
# - ``fur``: hair shell sections, like the thorax ones: position, half width and
#   half height as fractions of the thorax; the hair length is added on top. The
#   ends reach past the waist and the neck, so the hair hides both joins.
# - ``head``: sections from the crown down to the mouth: height, half width and
#   half depth; ``crown`` is the height of its top.
# - ``eyes``: sections of the right eye, or None when the texture paints them.
# - ``legs`` and ``antenna``: joints of one side, as ``(point, width, height)``.
# - ``mark``: only for the queen, where her dot of paint sits along the thorax.
# - ``wings``: name, root across and forward of the waist, tip across, slope down
#   the flank, clearance over the back and points across.


def worker_leg_joints(r, span, waist, neck):
    """The hind pair is the longest, with the broad shin that carries pollen."""
    return (
        (
            ((0.45, 2.45, neck - 1.0), r, r),
            ((span * 0.50, 2.55, neck + 0.10), r * 1.1, r * 1.1),
            ((span * 0.62, 0.95, neck + 1.05), r, r),
            ((span * 0.68, 0.0, neck + 2.0), r * 0.35, r * 0.35),
        ),
        (
            ((0.45, 2.45, neck - 1.95), r, r),
            ((span * 0.60, 2.75, neck - 1.9), r * 1.15, r * 1.15),
            ((span * 0.86, 0.95, neck - 2.4), r, r),
            ((span, 0.0, neck - 3.1), r * 0.35, r * 0.35),
        ),
        (
            ((0.45, 2.45, waist + 1.05), r * 1.1, r * 1.1),
            ((span * 0.62, 2.85, waist - 0.7), r * 1.25, r * 1.25),
            ((span * 0.80, 1.15, waist - 3.0), r * 0.9, r * 1.9),
            ((span * 0.84, 0.55, waist - 4.0), r * 0.7, r * 1.1),
            ((span * 0.88, 0.0, waist - 5.1), r * 0.35, r * 0.35),
        ),
    )


def drone_leg_joints(r, span, waist, neck):
    """Sturdy legs under a wide body; the hind shin is slim, with no basket."""
    return (
        (
            ((0.60, 2.95, neck - 1.2), r, r),
            ((span * 0.50, 3.05, neck + 0.10), r * 1.1, r * 1.1),
            ((span * 0.62, 1.15, neck + 1.25), r, r),
            ((span * 0.68, 0.0, neck + 2.3), r * 0.35, r * 0.35),
        ),
        (
            ((0.60, 2.95, neck - 2.5), r, r),
            ((span * 0.60, 3.30, neck - 2.5), r * 1.15, r * 1.15),
            ((span * 0.86, 1.15, neck - 3.1), r, r),
            ((span, 0.0, neck - 4.0), r * 0.35, r * 0.35),
        ),
        (
            ((0.60, 2.95, waist + 1.35), r * 1.1, r * 1.1),
            ((span * 0.64, 3.40, waist - 0.8), r * 1.25, r * 1.25),
            ((span * 0.80, 1.35, waist - 3.5), r * 0.9, r * 1.1),
            ((span * 0.84, 0.60, waist - 4.6), r * 0.7, r * 0.8),
            ((span * 0.88, 0.0, waist - 5.9), r * 0.35, r * 0.35),
        ),
    )


def queen_leg_joints(r, span, waist, neck):
    """Long slender legs, the hind pair far back; no pollen basket."""
    return (
        (
            ((0.50, 2.65, neck - 1.1), r, r),
            ((span * 0.50, 2.85, neck + 0.25), r * 1.1, r * 1.1),
            ((span * 0.64, 1.05, neck + 1.45), r * 0.9, r * 0.9),
            ((span * 0.70, 0.0, neck + 2.6), r * 0.35, r * 0.35),
        ),
        (
            ((0.50, 2.65, neck - 2.2), r, r),
            ((span * 0.58, 3.15, neck - 2.2), r * 1.15, r * 1.15),
            ((span * 0.85, 1.10, neck - 3.0), r * 0.9, r * 0.9),
            ((span, 0.0, neck - 4.0), r * 0.35, r * 0.35),
        ),
        (
            ((0.50, 2.65, waist + 1.2), r * 1.1, r * 1.1),
            ((span * 0.58, 3.30, waist - 1.0), r * 1.25, r * 1.25),
            ((span * 0.76, 1.30, waist - 4.0), r * 0.95, r * 1.1),
            ((span * 0.81, 0.55, waist - 5.3), r * 0.7, r * 0.8),
            ((span * 0.86, 0.0, waist - 6.8), r * 0.35, r * 0.35),
        ),
    )


def worker_antenna_joints(radius, y, face, reach):
    """A short straight base, then an elbow and the long whip."""
    return (
        ((0.28, y, face - 0.30), radius, radius),
        ((0.95, y + 0.95, face + 0.35), radius, radius),
        ((1.45, y + 0.25, face + reach), radius * 0.8, radius * 0.8),
    )


def drone_antenna_joints(radius, y, face, reach):
    """Set low between the eyes: a very short base and a long, thick whip."""
    return (
        ((0.30, y - 0.45, face - 0.45), radius, radius),
        ((0.80, y - 0.05, face + 0.30), radius, radius),
        ((1.75, y - 0.55, face + reach), radius * 0.9, radius * 0.9),
    )


WORKER_SHAPE = {
    "name": "WorkerBee",
    "materials": ("BeeBody", "BeeWing"),
    # A teardrop that tapers to the sting.
    "abdomen": (
        (0.00, 0.52, 0.50),
        (0.05, 0.74, 0.72),
        (0.15, 0.92, 0.90),
        (0.31, 1.00, 0.99),
        (0.48, 0.98, 0.99),
        (0.66, 0.84, 0.87),
        (0.82, 0.60, 0.65),
        (0.94, 0.30, 0.35),
    ),
    "abdomen_segments": 11,
    "droop": 0.22,
    "thorax": (
        (0.02, 0.60, 0.56),
        (0.22, 0.92, 0.90),
        (0.52, 1.00, 1.00),
        (0.80, 0.86, 0.84),
        (0.98, 0.56, 0.54),
    ),
    "thorax_segments": 10,
    "fur": (
        (-0.17, 0.86, 0.80),
        (0.24, 0.94, 0.92),
        (0.72, 0.94, 0.92),
        (1.08, 0.62, 0.62),
    ),
    # Wide between the eyes and narrow at the jaws: a triangle from the front.
    "head": (
        (0.95, 0.66, 0.50),
        (0.82, 0.95, 0.86),
        (0.66, 1.00, 1.00),
        (0.32, 0.64, 0.82),
        (0.05, 0.32, 0.44),
    ),
    "head_segments": 12,
    "crown": 1.0,
    "eyes": None,
    "legs": worker_leg_joints,
    "antenna": worker_antenna_joints,
    "wings": (
        ("hindWing", 1.25, 0.9, 1.85, 0.5, 0.06, 2),
        ("foreWing", 1.45, 1.9, 2.6, 1.1, 0.16, 3),
    ),
}

DRONE_SHAPE = {
    "name": "DroneBee",
    "materials": ("DroneBody", "DroneWing"),
    # A barrel that stays broad almost to the end and closes in a blunt dome.
    "abdomen": (
        (0.00, 0.50, 0.50),
        (0.05, 0.74, 0.74),
        (0.16, 0.93, 0.92),
        (0.34, 1.00, 1.00),
        (0.54, 1.00, 1.00),
        (0.72, 0.95, 0.94),
        (0.86, 0.80, 0.80),
        (0.95, 0.55, 0.56),
        (0.985, 0.31, 0.32),
    ),
    "abdomen_segments": 12,
    "droop": 0.12,
    "thorax": (
        (0.02, 0.62, 0.58),
        (0.20, 0.92, 0.90),
        (0.50, 1.00, 1.00),
        (0.80, 0.88, 0.86),
        (0.98, 0.58, 0.56),
    ),
    "thorax_segments": 12,
    "fur": (
        (-0.15, 0.86, 0.82),
        (0.24, 0.95, 0.94),
        (0.72, 0.95, 0.94),
        (1.06, 0.66, 0.66),
    ),
    # The skull is a narrow wedge that stays below the eyes: they give the head its
    # round outline.
    "head": (
        (0.80, 0.40, 0.50),
        (0.66, 0.66, 0.86),
        (0.36, 0.58, 0.88),
        (0.06, 0.34, 0.46),
    ),
    "head_segments": 10,
    "crown": 0.84,
    # Height, centre across, half width and half depth, as fractions of the head.
    # The two eyes run into each other on top of the head, as one dome with a
    # shallow cleft, and part lower down around a small triangle of face.
    "eyes": (
        (0.96, 0.24, 0.42, 0.52),
        (0.84, 0.33, 0.58, 0.82),
        (0.64, 0.38, 0.62, 0.98),
        (0.42, 0.57, 0.42, 0.88),
        (0.24, 0.62, 0.22, 0.52),
    ),
    "eye_segments": 12,
    "legs": drone_leg_joints,
    "antenna": drone_antenna_joints,
    "wings": (
        ("hindWing", 1.70, 1.2, 2.45, 0.7, 0.08, 2),
        ("foreWing", 1.95, 3.05, 3.45, 1.5, 0.20, 3),
    ),
}


QUEEN_SHAPE = {
    **WORKER_SHAPE,
    "name": "QueenBee",
    "materials": ("QueenBody", "QueenWing"),
    # Long and smooth, widest in its first third, then tapering to a point.
    "abdomen": (
        (0.00, 0.46, 0.46),
        (0.04, 0.68, 0.68),
        (0.12, 0.88, 0.87),
        (0.25, 1.00, 1.00),
        (0.40, 0.99, 1.00),
        (0.55, 0.92, 0.94),
        (0.69, 0.79, 0.82),
        (0.82, 0.59, 0.63),
        (0.92, 0.37, 0.41),
        (0.98, 0.18, 0.20),
    ),
    "abdomen_segments": 16,
    "droop": 0.26,
    "thorax_segments": 12,
    "head_segments": 12,
    "legs": queen_leg_joints,
    # Short for her body: they leave the last two fifths of the abdomen bare.
    "wings": (
        ("hindWing", 1.35, 1.4, 2.15, 0.6, 0.06, 2),
        ("foreWing", 1.55, 2.3, 2.75, 1.2, 0.16, 3),
    ),
    # Middle of the dot of paint along the thorax, from the waist to the neck.
    "mark": 0.56,
}


def bee_materials(shape):
    """Flat stand-ins; the app layers the baked set of the bee on both."""
    body_name, sheer_name = shape["materials"]
    body = make_material(body_name, (0.17, 0.09, 0.03), 0.6)
    sheer = make_material(sheer_name, (0.38, 0.32, 0.24), 0.35)
    principled = sheer.node_tree.nodes.get("Principled BSDF")
    if principled is not None:
        principled.inputs["Alpha"].default_value = 0.35
    return body, sheer


def build_bee(bee, shape, _materials):
    """Build a real-size bee, feet on the comb at Y = 0, facing +Z.

    Every opaque part shares one material and everything sheer (wings, hair
    fringe, contact shadow) another, so the app can merge the parts and draw a
    whole face of bees in two draw calls.
    """
    body_material, sheer_material = bee_materials(shape)
    name = shape["name"]
    root = make_root(name)

    abdomen_length = bee["abdomenLength"]
    thorax_length = bee["thoraxLength"]
    head_length = bee["headLength"]
    total = abdomen_length + thorax_length + head_length
    tail = -total / 2
    waist = tail + abdomen_length
    neck = waist + thorax_length
    face = neck + head_length

    # Abdomen: smooth, drooping a little towards its tip.
    half_width = bee["abdomenWidth"] / 2
    half_height = bee["abdomenHeight"] / 2
    belly = bee["standHeight"]

    def abdomen_centre(along):
        return belly + half_height * (1.06 - shape["droop"] * max(0.0, along - 0.42) / 0.58)

    abdomen_rings = [
        body_ring(
            width * half_width,
            height * half_height,
            height * half_height * 0.94,
            abdomen_centre(along) + (0.35 * (1 - along / 0.24) if along < 0.24 else 0),
            waist - along * abdomen_length,
            along,
        )
        for along, width, height in shape["abdomen"]
    ]
    abdomen = add_bee_part(
        f"{name}_Abdomen",
        [
            loft_piece(
                abdomen_rings,
                shape["abdomen_segments"],
                "abdomen",
                end_pole=((0, abdomen_centre(1.0) - 0.05, tail), 1.0),
            )
        ],
        body_material,
        root,
    )

    # Thorax: the hairy barrel that carries the wings and the legs.
    thorax_half_width = bee["thoraxWidth"] / 2
    thorax_half_height = bee["thoraxHeight"] / 2
    thorax_y = bee["bodyHeight"] - thorax_half_height

    def thorax_rings(sections, grow):
        return [
            body_ring(
                width * thorax_half_width + grow,
                height * thorax_half_height + grow,
                height * thorax_half_height,
                thorax_y,
                waist + along * thorax_length,
                (along - sections[0][0]) / (sections[-1][0] - sections[0][0]),
            )
            for along, width, height in sections
        ]

    thorax = add_bee_part(
        f"{name}_Thorax",
        [
            loft_piece(
                thorax_rings(shape["thorax"], 0.0),
                shape["thorax_segments"],
                "thorax",
                # The cones reach into the abdomen and the head, so the narrow
                # waist and neck never show a gap.
                start_pole=((0, thorax_y - 0.1, waist - 0.45), 0.0),
                end_pole=((0, thorax_y, neck + 0.6), 1.0),
            )
        ],
        body_material,
        root,
    )

    # Head: hangs from the neck with the face turned forwards and a little down.
    head_half_width = bee["headWidth"] / 2
    head_height = bee["headHeight"]
    head_z = neck + head_length / 2
    head_base = thorax_y - head_height * 0.56
    head_rings = [
        (
            (0, head_base + height * head_height, head_z - 0.10 * (0.5 - height)),
            (width * head_half_width, 0, 0),
            (0, 0, depth * head_length * 0.5),
            (0, 0, depth * head_length * 0.5),
            1.0 - height,
        )
        for height, width, depth in shape["head"]
    ]
    head_piece = loft_piece(
        head_rings,
        shape["head_segments"],
        "head",
        start_pole=((0, head_base + shape["crown"] * head_height, head_z - 0.05), 0.0),
        end_pole=((0, head_base, head_z), 1.0),
    )
    head = add_bee_part(
        f"{name}_Head",
        [head_piece],
        body_material,
        root,
    )

    eyes = []
    if shape["eyes"] is not None:
        eye_rings = [
            (
                (across * head_half_width, head_base + height * head_height, head_z),
                (width * head_half_width, 0, 0),
                (0, 0, depth * head_length * 0.5),
                (0, 0, depth * head_length * 0.5),
                1.0 - height,
            )
            for height, across, width, depth in shape["eyes"]
        ]
        top, bottom = eye_rings[0], eye_rings[-1]
        eye = loft_piece(
            eye_rings,
            shape["eye_segments"],
            "eye",
            start_pole=((top[0][0], head_base + head_height, head_z), 0.0),
            end_pole=((bottom[0][0], bottom[0][1] - 0.06 * head_height, head_z), 1.0),
        )
        eyes = [
            add_bee_part(f"{name}_Eyes", [eye, mirrored_piece(eye)], body_material, root)
        ]

    mark = []
    if "mark" in shape:
        rings = thorax_rings(shape["thorax"], 0.0)

        def thorax_top(x, z):
            depths = [ring[0][2] for ring in rings]
            half = np.interp(z, depths, [ring[1][0] for ring in rings])
            rise = np.interp(z, depths, [ring[2][1] for ring in rings])
            return float(thorax_y + rise * math.sqrt(max(0.0, 1 - (x / half) ** 2)))

        dot = dome_piece(
            bee["markDiameter"] / 2, thorax_top, waist + shape["mark"] * thorax_length, "mark"
        )
        mark = [add_bee_part(f"{name}_Mark", [dot], body_material, root, closed=False)]

    # Legs: rooted inside the thorax, so no open end shows; thigh, shin and foot
    # bent at the joints, the hind pair trailing backwards.
    leg_joints = shape["legs"](bee["legRadius"], bee["legSpan"] / 2, waist, neck)
    leg_pieces = [limb_piece(joints) for joints in leg_joints]
    legs = add_bee_part(
        f"{name}_Legs",
        leg_pieces + [mirrored_piece(piece) for piece in leg_pieces],
        body_material,
        root,
    )

    antenna = limb_piece(
        shape["antenna"](
            bee["antennaRadius"],
            head_base + head_height * 0.50,
            face,
            bee["antennaReach"],
        )
    )
    antennae = add_bee_part(
        f"{name}_Antennae",
        [antenna, mirrored_piece(antenna)],
        body_material,
        root,
    )

    # Wings: thin sheets folded back over the abdomen, the fore wing over the
    # hind wing. They rest on the back without cutting into it, and the fore
    # wing slopes down the flank, so it shows from the side too. The texture's
    # alpha cuts their outline.
    def back_height(x, z):
        """Top of the abdomen at a point, or far below where there is none."""
        if not tail <= z <= waist:
            return -math.inf
        tip = ((0, abdomen_centre(1.0) - 0.05, tail), (0, 0, 0), (0, 0, 0))
        rings = [*reversed(abdomen_rings)]
        depths = [tail] + [ring[0][2] for ring in rings]
        half = np.interp(z, depths, [tip[1][0]] + [ring[1][0] for ring in rings])
        if abs(x) >= half:
            return -math.inf
        centre = np.interp(z, depths, [tip[0][1]] + [ring[0][1] for ring in rings])
        rise = np.interp(z, depths, [tip[2][1]] + [ring[2][1] for ring in rings])
        return float(centre + rise * math.sqrt(1 - (x / half) ** 2))

    root_y = thorax_y + thorax_half_height * 0.62
    wing_pieces = []
    for wing, root_x, root_ahead, tip_x, slope, clearance, across in shape["wings"]:
        length = bee[f"{wing}Length"]
        width = bee[f"{wing}Width"]
        root_z = waist + root_ahead
        alongs = (0.0, 0.42, 1.0)
        points = []
        for along in alongs:
            swing = math.sin(min(1.0, along * 1.4) * math.pi / 2)
            outer = root_x + (tip_x - root_x) * swing + 0.35 * math.sin(along * math.pi)
            for column in range(across):
                share = column / (across - 1)
                drop = slope * swing * (1 - share) ** 1.5
                points.append((outer - share * width, root_y - drop, root_z - along * length))
        points = rest_sheet_on(points, across, back_height, clearance)
        stations = [
            (points[row * across : (row + 1) * across], along)
            for row, along in enumerate(alongs)
        ]
        wing_pieces.append(sheet_piece(stations, wing))
    # Hind wings first, so blending draws the fore wings over them.
    wing_order = [
        wing_pieces[0],
        mirrored_piece(wing_pieces[0]),
        wing_pieces[1],
        mirrored_piece(wing_pieces[1]),
    ]
    wings = add_bee_part(f"{name}_Wings", wing_order, sheer_material, root, closed=False)

    # Hair fringe: a sheer shell just outside the thorax.
    fur = add_bee_part(
        f"{name}_Fur",
        [
            loft_piece(
                thorax_rings(shape["fur"], bee["furLength"]), shape["thorax_segments"], "fur"
            )
        ],
        sheer_material,
        root,
    )

    # Soft contact shadow on the comb: the bees cast none in the shadow map.
    shadow_half_width = bee["abdomenWidth"] * 0.85
    shadow = add_bee_part(
        f"{name}_ContactShadow",
        [
            sheet_piece(
                (
                    (
                        (
                            (shadow_half_width, 0.02, face + 0.4),
                            (-shadow_half_width, 0.02, face + 0.4),
                        ),
                        0.0,
                    ),
                    (
                        (
                            (shadow_half_width, 0.02, tail),
                            (-shadow_half_width, 0.02, tail),
                        ),
                        1.0,
                    ),
                ),
                "contactShadow",
            )
        ],
        sheer_material,
        root,
        closed=False,
    )

    return root, [abdomen, thorax, head, *eyes, *mark, legs, antennae, shadow, fur, wings]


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
        generate_model(WORKER_BEE_FILE, build_bee, dimensions["workerBee"], WORKER_SHAPE)
        generate_model(DRONE_BEE_FILE, build_bee, dimensions["droneBee"], DRONE_SHAPE)
        generate_model(QUEEN_BEE_FILE, build_bee, dimensions["queenBee"], QUEEN_SHAPE)
    finally:
        shutil.rmtree(texture_directory, ignore_errors=True)


if __name__ == "__main__":
    main()
