/** Stable GLB file names and node names shared by the app and the model tests. */
export const BROOD_BOX_MODEL_FILE = 'brood-box.glb';
export const BROOD_FRAME_MODEL_FILE = 'brood-frame.glb';
/** Name prefix of the numbered brood-frame instances in the assembled hive. */
export const BROOD_FRAME_NAME_PREFIX = 'BroodFrame_';
/** Name prefix of the numbered super-frame instances in the assembled hive. */
export const SUPER_FRAME_NAME_PREFIX = 'SuperFrame_';
export const BOTTOM_BOARD_MODEL_FILE = 'bottom-board.glb';
export const TRAY_MODEL_FILE = 'tray.glb';
export const LANDING_BOARD_MODEL_FILE = 'landing-board.glb';
export const ENTRANCE_REDUCER_MODEL_FILE = 'entrance-reducer.glb';
export const QUEEN_EXCLUDER_MODEL_FILE = 'queen-excluder.glb';
export const SUPER_BOX_MODEL_FILE = 'super-box.glb';
export const SUPER_FRAME_MODEL_FILE = 'super-frame.glb';
export const INNER_COVER_MODEL_FILE = 'inner-cover.glb';
export const ROOF_MODEL_FILE = 'roof.glb';
export const FRAME_RACK_MODEL_FILE = 'frame-rack.glb';
export const WORKER_BEE_MODEL_FILE = 'worker-bee.glb';
export const DRONE_BEE_MODEL_FILE = 'drone-bee.glb';
export const QUEEN_BEE_MODEL_FILE = 'queen-bee.glb';

export const BROOD_BOX_NODES = {
  root: 'BroodBox',
  wallFront: 'BroodBox_WallFront',
  wallBack: 'BroodBox_WallBack',
  wallLeft: 'BroodBox_WallLeft',
  wallRight: 'BroodBox_WallRight',
  castellationsFront: 'BroodBox_CastellationsFront',
  castellationsBack: 'BroodBox_CastellationsBack',
  handleLeft: 'BroodBox_HandleLeft',
  handleRight: 'BroodBox_HandleRight',
  cornerClips: 'BroodBox_CornerClips',
  canopy: 'BroodBox_Canopy',
  canopyBatten: 'BroodBox_CanopyBatten',
  porchLeft: 'BroodBox_PorchLeft',
  porchRight: 'BroodBox_PorchRight',
} as const;

export const BROOD_FRAME_NODES = {
  root: 'BroodFrame',
  topBar: 'BroodFrame_TopBar',
  sideBarLeft: 'BroodFrame_SideBarLeft',
  sideBarRight: 'BroodFrame_SideBarRight',
  bottomBar: 'BroodFrame_BottomBar',
} as const;

/** The pivots a held frame hangs under while it is in the close-up view. */
export const HELD_BROOD_FRAME_NODE = 'HeldBroodFrame';
export const HELD_SUPER_FRAME_NODE = 'HeldSuperFrame';
export const HELD_FRAME_NODES: ReadonlySet<string> = new Set([
  HELD_BROOD_FRAME_NODE,
  HELD_SUPER_FRAME_NODE,
]);

export const BOTTOM_BOARD_NODES = {
  root: 'BottomBoard',
  rimFront: 'BottomBoard_RimFront',
  rimBack: 'BottomBoard_RimBack',
  rimLeft: 'BottomBoard_RimLeft',
  rimRight: 'BottomBoard_RimRight',
  screen: 'BottomBoard_Screen',
  cornerClips: 'BottomBoard_CornerClips',
  runnerLeft: 'BottomBoard_RunnerLeft',
  runnerRight: 'BottomBoard_RunnerRight',
} as const;

export const TRAY_NODES = {
  root: 'Tray',
  base: 'Tray_Base',
} as const;

export const LANDING_BOARD_NODES = {
  root: 'LandingBoard',
  board: 'LandingBoard_Board',
} as const;

export const ENTRANCE_REDUCER_NODES = {
  root: 'EntranceReducer',
  left: 'EntranceReducer_Left',
  right: 'EntranceReducer_Right',
} as const;

export const QUEEN_EXCLUDER_NODES = {
  root: 'QueenExcluder',
  straps: 'QueenExcluder_Straps',
  wires: 'QueenExcluder_Wires',
} as const;

export const SUPER_BOX_NODES = {
  root: 'SuperBox',
  wallFront: 'SuperBox_WallFront',
  wallBack: 'SuperBox_WallBack',
  wallLeft: 'SuperBox_WallLeft',
  wallRight: 'SuperBox_WallRight',
  castellationsFront: 'SuperBox_CastellationsFront',
  castellationsBack: 'SuperBox_CastellationsBack',
  handHoldLeft: 'SuperBox_HandHoldLeft',
  handHoldRight: 'SuperBox_HandHoldRight',
  cornerClips: 'SuperBox_CornerClips',
} as const;

export const SUPER_FRAME_NODES = {
  root: 'SuperFrame',
  topBar: 'SuperFrame_TopBar',
  sideBarLeft: 'SuperFrame_SideBarLeft',
  sideBarRight: 'SuperFrame_SideBarRight',
  bottomBar: 'SuperFrame_BottomBar',
} as const;

export const INNER_COVER_NODES = {
  root: 'InnerCover',
  rim: 'InnerCover_Rim',
  board: 'InnerCover_Board',
} as const;

export const ROOF_NODES = {
  root: 'Roof',
  top: 'Roof_Top',
  skirtFront: 'Roof_SkirtFront',
  skirtBack: 'Roof_SkirtBack',
  skirtLeft: 'Roof_SkirtLeft',
  skirtRight: 'Roof_SkirtRight',
  hem: 'Roof_Hem',
  cornerFolds: 'Roof_CornerFolds',
  frame: 'Roof_Frame',
} as const;

export const FRAME_RACK_NODES = {
  root: 'FrameRack',
  rails: 'FrameRack_Rails',
  legs: 'FrameRack_Legs',
  braces: 'FrameRack_Braces',
} as const;

export const WORKER_BEE_NODES = {
  root: 'WorkerBee',
  abdomen: 'WorkerBee_Abdomen',
  thorax: 'WorkerBee_Thorax',
  head: 'WorkerBee_Head',
  legs: 'WorkerBee_Legs',
  antennae: 'WorkerBee_Antennae',
  contactShadow: 'WorkerBee_ContactShadow',
  fur: 'WorkerBee_Fur',
  wings: 'WorkerBee_Wings',
} as const;

/** The two materials of the worker: everything opaque, and everything sheer. */
export const WORKER_BEE_MATERIALS = {
  body: 'BeeBody',
  sheer: 'BeeWing',
} as const;

/** Like the worker, plus the huge eyes as a node of their own. */
export const DRONE_BEE_NODES = {
  root: 'DroneBee',
  abdomen: 'DroneBee_Abdomen',
  thorax: 'DroneBee_Thorax',
  head: 'DroneBee_Head',
  eyes: 'DroneBee_Eyes',
  legs: 'DroneBee_Legs',
  antennae: 'DroneBee_Antennae',
  contactShadow: 'DroneBee_ContactShadow',
  fur: 'DroneBee_Fur',
  wings: 'DroneBee_Wings',
} as const;

/** The drone's own pair of materials, so it can carry its own texture set. */
export const DRONE_BEE_MATERIALS = {
  body: 'DroneBody',
  sheer: 'DroneWing',
} as const;

/** Like the worker, plus the dot of paint on the thorax as a node of its own. */
export const QUEEN_BEE_NODES = {
  root: 'QueenBee',
  abdomen: 'QueenBee_Abdomen',
  thorax: 'QueenBee_Thorax',
  head: 'QueenBee_Head',
  mark: 'QueenBee_Mark',
  legs: 'QueenBee_Legs',
  antennae: 'QueenBee_Antennae',
  contactShadow: 'QueenBee_ContactShadow',
  fur: 'QueenBee_Fur',
  wings: 'QueenBee_Wings',
} as const;

/** The queen's own pair of materials, so she can carry her own texture set. */
export const QUEEN_BEE_MATERIALS = {
  body: 'QueenBody',
  sheer: 'QueenWing',
} as const;
