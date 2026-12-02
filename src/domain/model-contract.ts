/** Stable GLB file names and node names shared by the app and the model tests. */
export const BROOD_BOX_MODEL_FILE = 'brood-box.glb';
export const BROOD_FRAME_MODEL_FILE = 'brood-frame.glb';
export const BOTTOM_BOARD_MODEL_FILE = 'bottom-board.glb';
export const TRAY_MODEL_FILE = 'tray.glb';
export const LANDING_BOARD_MODEL_FILE = 'landing-board.glb';
export const ENTRANCE_REDUCER_MODEL_FILE = 'entrance-reducer.glb';

export const BROOD_BOX_NODES = {
  root: 'BroodBox',
  wallFront: 'BroodBox_WallFront',
  wallBack: 'BroodBox_WallBack',
  wallLeft: 'BroodBox_WallLeft',
  wallRight: 'BroodBox_WallRight',
} as const;

export const BROOD_FRAME_NODES = {
  root: 'BroodFrame',
  topBar: 'BroodFrame_TopBar',
  sideBarLeft: 'BroodFrame_SideBarLeft',
  sideBarRight: 'BroodFrame_SideBarRight',
  bottomBar: 'BroodFrame_BottomBar',
} as const;

export const BOTTOM_BOARD_NODES = {
  root: 'BottomBoard',
  rimFront: 'BottomBoard_RimFront',
  rimBack: 'BottomBoard_RimBack',
  rimLeft: 'BottomBoard_RimLeft',
  rimRight: 'BottomBoard_RimRight',
  screen: 'BottomBoard_Screen',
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
