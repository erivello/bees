import rawDimensions from '../../shared/dimensions.json';

export const MILLIMETRES_PER_METRE = 1000;

export interface BroodBoxDimensions {
  /** Internal left-to-right width, across the frames. */
  internalWidth: number;
  /** Internal front-to-back depth, along the top bars. */
  internalDepth: number;
  /** Height of the box walls above the bottom board. */
  wallHeight: number;
  wallThickness: number;
  frameCount: number;
  frameSpacing: number;
  /** Width of the frame body along the top bar. */
  frameWidth: number;
  frameHeight: number;
  /** Overall top bar length, including the lugs that rest on the rebates. */
  topBarLength: number;
}

export interface BroodFrameDimensions {
  /** Vertical thickness of the top bar. */
  topBarThickness: number;
  /** Depth of the top bar across the comb. */
  topBarDepth: number;
  /** Length of each lug beyond the frame body, along the top bar. */
  lugLength: number;
  /** Vertical thickness of the thinned lug that rests on the rebate. */
  lugThickness: number;
  /** Thickness of the side bars in the frame plane. */
  sideBarThickness: number;
  /** Depth of the side bars across the comb. */
  sideBarDepth: number;
  /** Vertical thickness of the bottom bar. */
  bottomBarThickness: number;
  /** Depth of the bottom bar across the comb. */
  bottomBarDepth: number;
  /** Width of the foundation groove under the top bar. */
  foundationGrooveWidth: number;
  /** Depth of the foundation groove under the top bar. */
  foundationGrooveDepth: number;
}

export interface FrameRestDimensions {
  /** How far the top-bar lugs overlap the box walls, front and back. */
  rebateDepth: number;
  /** Gap above the top bars and around the bottom bars, the bees' passage. */
  beeSpace: number;
  /** Thickness of the notched metal castellation strips. */
  castellationThickness: number;
  /** Height of the castellation teeth above the rebate shelf. */
  castellationHeight: number;
}

export interface BottomBoardDimensions {
  length: number;
  width: number;
  height: number;
  rimWidth: number;
  screenThickness: number;
  trayLength: number;
  trayWidth: number;
  /** Overall height of the tray, rims included. */
  trayHeight: number;
  /** Thickness of the galvanised sheet the tray is folded from. */
  traySheetThickness: number;
  /** Height of the folded rims above the tray base. */
  trayRimHeight: number;
  /** How far the tray slides out of the back of the bottom board. */
  traySlideDistance: number;
  /** Width of the two runners under the board's long sides. */
  runnerWidth: number;
  /** Height of the runners, which raise the hive off the ground. */
  runnerHeight: number;
}

export interface LandingBoardDimensions {
  length: number;
  depth: number;
  thickness: number;
}

export interface EntranceReducerDimensions {
  width: number;
  height: number;
  thickness: number;
  /** Width of each comb slot that lets the bees through. */
  slotWidth: number;
  /** Height of the comb slots, open along the bottom edge. */
  slotHeight: number;
  /** Number of comb slots along the entrance. */
  slotCount: number;
}

export interface EntranceCanopyDimensions {
  /** How far the sheet projects forward from the front wall. */
  projection: number;
  /** Downward slope of the sheet, in degrees. */
  slopeDegrees: number;
  /** Height above the brood box bottom where the sheet meets the front wall. */
  mountHeight: number;
  /** Thickness of the galvanised sheet. */
  sheetThickness: number;
  /** Height of the sheet folded up against the front wall. */
  backFlangeHeight: number;
  /** Height of the drip edge folded down at the front. */
  frontLipHeight: number;
  /** Height of the sheet folded down over the outside of the porch side panels. */
  sideFlangeHeight: number;
  /** Thickness of the wooden porch side panels the canopy rests on. */
  sidePanelThickness: number;
  /** How far the porch side panels stand out from the front wall. */
  sidePanelDepth: number;
  /** Height of the wooden batten that fixes the sheet to the wall. */
  battenHeight: number;
  /** How far the wooden batten stands out from the front wall. */
  battenDepth: number;
}

export interface QueenExcluderDimensions {
  length: number;
  width: number;
  /** Overall height of the grid, wire diameter plus strap thickness. */
  thickness: number;
  /** Diameter of the round wires that let the bees through. */
  wireDiameter: number;
  /** Centre-to-centre distance of the wires, along the box length. */
  wirePitch: number;
  /** Number of flat cross straps, one on each edge and evenly spaced. */
  strapCount: number;
  /** Width of each flat cross strap, across the wires. */
  strapWidth: number;
  /** Thickness of the flat cross straps under the wires. */
  strapThickness: number;
}

export type SuperBoxDimensions = BroodBoxDimensions;

export type SuperFrameDimensions = BroodFrameDimensions;

export interface InnerCoverDimensions {
  length: number;
  width: number;
  height: number;
  /** Thickness of the board that closes the bottom of the tray. */
  boardThickness: number;
  /** Width of the wooden rim around the tray. */
  rimWidth: number;
  /** Diameter of the round central feeder hole. */
  holeDiameter: number;
}

export interface RoofDimensions {
  length: number;
  width: number;
  height: number;
  sheetThickness: number;
  /** Height of the inward hem folded along the bottom of the metal skirts. */
  hemHeight: number;
  /** How far the hem folds inward from the metal skirt. */
  hemDepth: number;
  /** Width of the folded metal overlap at each roof corner. */
  cornerFoldWidth: number;
  /** Section of the wooden frame under the metal sheet. */
  frameWidth: number;
}

export interface HardwareDimensions {
  /** Length of the metal folding handle on the brood box long sides. */
  handleWidth: number;
  /** Height of the metal folding handle. */
  handleHeight: number;
  /** Thickness of the folded handle and of the seat cut for it. */
  handleThickness: number;
  /** Width of each of the two arms of the folding handle. */
  handleArmWidth: number;
  /** Height of the grip bar that joins the two arms. */
  handleGripHeight: number;
  /** Length of the hand-hold recess on the super long sides. */
  handholdWidth: number;
  /** Height of the hand-hold recess. */
  handholdHeight: number;
  /** Depth of the hand-hold recess into the super wall. */
  handholdDepth: number;
  /** Thickness of the wooden liner at the back of the hand-hold recess. */
  handholdLinerThickness: number;
  /** Length of each leg of the metal corner clips. */
  cornerClipWidth: number;
  /** Shorter corner-clip legs on the bottom board, to clear the entrance and tray slot. */
  bottomBoardCornerClipWidth: number;
  /** Height of the metal corner clips. */
  cornerClipHeight: number;
  /** Thickness of the metal corner clips. */
  cornerClipThickness: number;
  /** How far the corner clips stand proud of the component they fasten. */
  cornerClipProud: number;
}

/** Measures of one kind of bee; worker, drone and queen share the same list. */
export interface BeeDimensions {
  /** Length of the abdomen along the body, about half the bee. */
  abdomenLength: number;
  /** Widest across-the-body size of the abdomen. */
  abdomenWidth: number;
  /** Dorsal-to-ventral height of the abdomen. */
  abdomenHeight: number;
  /** Length of the thorax along the body. */
  thoraxLength: number;
  /** Widest across-the-body size of the thorax. */
  thoraxWidth: number;
  /** Dorsal-to-ventral height of the thorax. */
  thoraxHeight: number;
  /** Length of the head along the body. */
  headLength: number;
  /** Widest across-the-body size of the head, eyes included. */
  headWidth: number;
  /** Height of the face from the crown to the jaws. */
  headHeight: number;
  /** How far the belly stands above the comb. */
  standHeight: number;
  /** Height of the back of the thorax above the comb. */
  bodyHeight: number;
  /** Length of a fore wing, folded back over the abdomen. */
  foreWingLength: number;
  /** Widest size of a fore wing. */
  foreWingWidth: number;
  /** Length of a hind wing, folded under the fore wing. */
  hindWingLength: number;
  /** Widest size of a hind wing. */
  hindWingWidth: number;
  /** Radius of a leg at the thigh. */
  legRadius: number;
  /** Distance between the feet of the widest pair of legs. */
  legSpan: number;
  /** Radius of an antenna. */
  antennaRadius: number;
  /** How far the antennae reach in front of the face. */
  antennaReach: number;
  /** Length of the hair on the thorax. */
  furLength: number;
}

/** The queen also carries the dot of paint that marks her year of birth. */
export interface QueenBeeDimensions extends BeeDimensions {
  /** Diameter of the mark on top of the thorax. */
  markDiameter: number;
}

export interface CombDimensions {
  /** Across-the-flats size of one worker cell, the honeycomb pitch. */
  cellSize: number;
  /** Across-the-flats size of one drone cell, larger than a worker cell. */
  droneCellSize: number;
  /** Depth of one cell cavity from the comb midrib to its opening. */
  cellDepth: number;
  /**
   * Distance the cap sits back from the cell opening. The wax walls
   * themselves are drawn as single quads, without a modelled thickness.
   */
  wallThickness: number;
  /** Thickness of the shared midrib between the two comb faces. */
  midribThickness: number;
  /** Gap between the comb and the frame's inner edges. */
  margin: number;
  /** Height of a flat worker or honey capping, from its base just inside the cell opening. */
  cappingHeight: number;
  /** Height of the dome of a drone capping, from its base just inside the cell opening. */
  droneCappingHeight: number;
  /** Across-the-flats width of an empty queen cup. */
  queenCupWidth: number;
  /** How far an empty queen cup stands out beyond the comb face. */
  queenCupDepth: number;
  /** Fraction of a side frame's comb height left as smooth undrawn foundation. */
  foundationExtent: number;
}

export interface FrameRackDimensions {
  /** Centre-to-centre distance between two frames hung on the rack. */
  slotSpacing: number;
  /** Wood left beyond the first and last slot at each end. */
  endMargin: number;
  /** Width of each of the two rails the frame lugs rest on. */
  railWidth: number;
  /** Vertical thickness of the rails. */
  railThickness: number;
  /** Height of the rail top above the ground. */
  railHeight: number;
  /** Width of each of the four legs along the rack length. */
  legWidth: number;
  /** Depth of each leg across the rack. */
  legDepth: number;
  /** Height of the cross brace at each end. */
  braceHeight: number;
  /** Height of the bottom of each cross brace above the ground. */
  braceElevation: number;
  /** Gap between the hive side and the rack. */
  clearance: number;
}

export interface InspectionDimensions {
  /** Gap between the hive side and the nearest component set down beside it. */
  restClearance: number;
  /** Gap between components resting side by side beside the hive. */
  restSpacing: number;
  /** How high a component is lifted while it is moved on or off the hive. */
  liftHeight: number;
  /**
   * How high a brood frame's centre is lifted out of the box, enough to clear
   * the rim by half the frame diagonal so it can turn without touching.
   */
  frameLiftHeight: number;
  /** How far the close-up view stands from a frame held for inspection. */
  closeUpDistance: number;
}

export interface HiveDimensions {
  units: 'millimetres';
  frameRest: FrameRestDimensions;
  broodBox: BroodBoxDimensions;
  broodFrame: BroodFrameDimensions;
  bottomBoard: BottomBoardDimensions;
  landingBoard: LandingBoardDimensions;
  entranceReducer: EntranceReducerDimensions;
  entranceCanopy: EntranceCanopyDimensions;
  queenExcluder: QueenExcluderDimensions;
  superBox: SuperBoxDimensions;
  superFrame: SuperFrameDimensions;
  innerCover: InnerCoverDimensions;
  roof: RoofDimensions;
  hardware: HardwareDimensions;
  workerBee: BeeDimensions;
  droneBee: BeeDimensions;
  queenBee: QueenBeeDimensions;
  comb: CombDimensions;
  frameRack: FrameRackDimensions;
  inspection: InspectionDimensions;
}

export interface Size3 {
  length: number;
  width: number;
  height: number;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

function readSubObject(source: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = source[key];
  if (typeof value !== 'object' || value === null) {
    throw new Error(`Invalid dimensions file: ${key} is missing.`);
  }
  return value as Record<string, unknown>;
}

function readPositiveNumber(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid dimension "${key}": expected a positive number.`);
  }
  return value;
}

function readPositiveInteger(source: Record<string, unknown>, key: string): number {
  const value = readPositiveNumber(source, key);
  if (!Number.isInteger(value)) {
    throw new Error(`Invalid dimension "${key}": expected an integer.`);
  }
  return value;
}

function readFraction(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value >= 1) {
    throw new Error(`Invalid dimension "${key}": expected a fraction between 0 and 1.`);
  }
  return value;
}

function readFrameRest(source: Record<string, unknown>): FrameRestDimensions {
  return {
    rebateDepth: readPositiveNumber(source, 'rebateDepth'),
    beeSpace: readPositiveNumber(source, 'beeSpace'),
    castellationThickness: readPositiveNumber(source, 'castellationThickness'),
    castellationHeight: readPositiveNumber(source, 'castellationHeight'),
  };
}

function readBroodBox(source: Record<string, unknown>): BroodBoxDimensions {
  return {
    internalWidth: readPositiveNumber(source, 'internalWidth'),
    internalDepth: readPositiveNumber(source, 'internalDepth'),
    wallHeight: readPositiveNumber(source, 'wallHeight'),
    wallThickness: readPositiveNumber(source, 'wallThickness'),
    frameCount: readPositiveInteger(source, 'frameCount'),
    frameSpacing: readPositiveNumber(source, 'frameSpacing'),
    frameWidth: readPositiveNumber(source, 'frameWidth'),
    frameHeight: readPositiveNumber(source, 'frameHeight'),
    topBarLength: readPositiveNumber(source, 'topBarLength'),
  };
}

function readBroodFrame(source: Record<string, unknown>): BroodFrameDimensions {
  return {
    topBarThickness: readPositiveNumber(source, 'topBarThickness'),
    topBarDepth: readPositiveNumber(source, 'topBarDepth'),
    lugLength: readPositiveNumber(source, 'lugLength'),
    lugThickness: readPositiveNumber(source, 'lugThickness'),
    sideBarThickness: readPositiveNumber(source, 'sideBarThickness'),
    sideBarDepth: readPositiveNumber(source, 'sideBarDepth'),
    bottomBarThickness: readPositiveNumber(source, 'bottomBarThickness'),
    bottomBarDepth: readPositiveNumber(source, 'bottomBarDepth'),
    foundationGrooveWidth: readPositiveNumber(source, 'foundationGrooveWidth'),
    foundationGrooveDepth: readPositiveNumber(source, 'foundationGrooveDepth'),
  };
}

function readBottomBoard(source: Record<string, unknown>): BottomBoardDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    height: readPositiveNumber(source, 'height'),
    rimWidth: readPositiveNumber(source, 'rimWidth'),
    screenThickness: readPositiveNumber(source, 'screenThickness'),
    trayLength: readPositiveNumber(source, 'trayLength'),
    trayWidth: readPositiveNumber(source, 'trayWidth'),
    trayHeight: readPositiveNumber(source, 'trayHeight'),
    traySheetThickness: readPositiveNumber(source, 'traySheetThickness'),
    trayRimHeight: readPositiveNumber(source, 'trayRimHeight'),
    traySlideDistance: readPositiveNumber(source, 'traySlideDistance'),
    runnerWidth: readPositiveNumber(source, 'runnerWidth'),
    runnerHeight: readPositiveNumber(source, 'runnerHeight'),
  };
}

function readLandingBoard(source: Record<string, unknown>): LandingBoardDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    depth: readPositiveNumber(source, 'depth'),
    thickness: readPositiveNumber(source, 'thickness'),
  };
}

function readEntranceReducer(source: Record<string, unknown>): EntranceReducerDimensions {
  return {
    width: readPositiveNumber(source, 'width'),
    height: readPositiveNumber(source, 'height'),
    thickness: readPositiveNumber(source, 'thickness'),
    slotWidth: readPositiveNumber(source, 'slotWidth'),
    slotHeight: readPositiveNumber(source, 'slotHeight'),
    slotCount: readPositiveInteger(source, 'slotCount'),
  };
}

function readEntranceCanopy(source: Record<string, unknown>): EntranceCanopyDimensions {
  return {
    projection: readPositiveNumber(source, 'projection'),
    slopeDegrees: readPositiveNumber(source, 'slopeDegrees'),
    mountHeight: readPositiveNumber(source, 'mountHeight'),
    sheetThickness: readPositiveNumber(source, 'sheetThickness'),
    backFlangeHeight: readPositiveNumber(source, 'backFlangeHeight'),
    frontLipHeight: readPositiveNumber(source, 'frontLipHeight'),
    sideFlangeHeight: readPositiveNumber(source, 'sideFlangeHeight'),
    sidePanelThickness: readPositiveNumber(source, 'sidePanelThickness'),
    sidePanelDepth: readPositiveNumber(source, 'sidePanelDepth'),
    battenHeight: readPositiveNumber(source, 'battenHeight'),
    battenDepth: readPositiveNumber(source, 'battenDepth'),
  };
}

function readQueenExcluder(source: Record<string, unknown>): QueenExcluderDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    thickness: readPositiveNumber(source, 'thickness'),
    wireDiameter: readPositiveNumber(source, 'wireDiameter'),
    wirePitch: readPositiveNumber(source, 'wirePitch'),
    strapCount: readPositiveInteger(source, 'strapCount'),
    strapWidth: readPositiveNumber(source, 'strapWidth'),
    strapThickness: readPositiveNumber(source, 'strapThickness'),
  };
}

function readInnerCover(source: Record<string, unknown>): InnerCoverDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    height: readPositiveNumber(source, 'height'),
    boardThickness: readPositiveNumber(source, 'boardThickness'),
    rimWidth: readPositiveNumber(source, 'rimWidth'),
    holeDiameter: readPositiveNumber(source, 'holeDiameter'),
  };
}

function readRoof(source: Record<string, unknown>): RoofDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    height: readPositiveNumber(source, 'height'),
    sheetThickness: readPositiveNumber(source, 'sheetThickness'),
    hemHeight: readPositiveNumber(source, 'hemHeight'),
    hemDepth: readPositiveNumber(source, 'hemDepth'),
    cornerFoldWidth: readPositiveNumber(source, 'cornerFoldWidth'),
    frameWidth: readPositiveNumber(source, 'frameWidth'),
  };
}

function readHardware(source: Record<string, unknown>): HardwareDimensions {
  return {
    handleWidth: readPositiveNumber(source, 'handleWidth'),
    handleHeight: readPositiveNumber(source, 'handleHeight'),
    handleThickness: readPositiveNumber(source, 'handleThickness'),
    handleArmWidth: readPositiveNumber(source, 'handleArmWidth'),
    handleGripHeight: readPositiveNumber(source, 'handleGripHeight'),
    handholdWidth: readPositiveNumber(source, 'handholdWidth'),
    handholdHeight: readPositiveNumber(source, 'handholdHeight'),
    handholdDepth: readPositiveNumber(source, 'handholdDepth'),
    handholdLinerThickness: readPositiveNumber(source, 'handholdLinerThickness'),
    cornerClipWidth: readPositiveNumber(source, 'cornerClipWidth'),
    bottomBoardCornerClipWidth: readPositiveNumber(source, 'bottomBoardCornerClipWidth'),
    cornerClipHeight: readPositiveNumber(source, 'cornerClipHeight'),
    cornerClipThickness: readPositiveNumber(source, 'cornerClipThickness'),
    cornerClipProud: readPositiveNumber(source, 'cornerClipProud'),
  };
}

function readFrameRack(source: Record<string, unknown>): FrameRackDimensions {
  return {
    slotSpacing: readPositiveNumber(source, 'slotSpacing'),
    endMargin: readPositiveNumber(source, 'endMargin'),
    railWidth: readPositiveNumber(source, 'railWidth'),
    railThickness: readPositiveNumber(source, 'railThickness'),
    railHeight: readPositiveNumber(source, 'railHeight'),
    legWidth: readPositiveNumber(source, 'legWidth'),
    legDepth: readPositiveNumber(source, 'legDepth'),
    braceHeight: readPositiveNumber(source, 'braceHeight'),
    braceElevation: readPositiveNumber(source, 'braceElevation'),
    clearance: readPositiveNumber(source, 'clearance'),
  };
}

function readInspection(source: Record<string, unknown>): InspectionDimensions {
  return {
    restClearance: readPositiveNumber(source, 'restClearance'),
    restSpacing: readPositiveNumber(source, 'restSpacing'),
    liftHeight: readPositiveNumber(source, 'liftHeight'),
    frameLiftHeight: readPositiveNumber(source, 'frameLiftHeight'),
    closeUpDistance: readPositiveNumber(source, 'closeUpDistance'),
  };
}

function readBee(source: Record<string, unknown>): BeeDimensions {
  return {
    abdomenLength: readPositiveNumber(source, 'abdomenLength'),
    abdomenWidth: readPositiveNumber(source, 'abdomenWidth'),
    abdomenHeight: readPositiveNumber(source, 'abdomenHeight'),
    thoraxLength: readPositiveNumber(source, 'thoraxLength'),
    thoraxWidth: readPositiveNumber(source, 'thoraxWidth'),
    thoraxHeight: readPositiveNumber(source, 'thoraxHeight'),
    headLength: readPositiveNumber(source, 'headLength'),
    headWidth: readPositiveNumber(source, 'headWidth'),
    headHeight: readPositiveNumber(source, 'headHeight'),
    standHeight: readPositiveNumber(source, 'standHeight'),
    bodyHeight: readPositiveNumber(source, 'bodyHeight'),
    foreWingLength: readPositiveNumber(source, 'foreWingLength'),
    foreWingWidth: readPositiveNumber(source, 'foreWingWidth'),
    hindWingLength: readPositiveNumber(source, 'hindWingLength'),
    hindWingWidth: readPositiveNumber(source, 'hindWingWidth'),
    legRadius: readPositiveNumber(source, 'legRadius'),
    legSpan: readPositiveNumber(source, 'legSpan'),
    antennaRadius: readPositiveNumber(source, 'antennaRadius'),
    antennaReach: readPositiveNumber(source, 'antennaReach'),
    furLength: readPositiveNumber(source, 'furLength'),
  };
}

function readQueenBee(source: Record<string, unknown>): QueenBeeDimensions {
  return { ...readBee(source), markDiameter: readPositiveNumber(source, 'markDiameter') };
}

function readComb(source: Record<string, unknown>): CombDimensions {
  return {
    cellSize: readPositiveNumber(source, 'cellSize'),
    droneCellSize: readPositiveNumber(source, 'droneCellSize'),
    cellDepth: readPositiveNumber(source, 'cellDepth'),
    wallThickness: readPositiveNumber(source, 'wallThickness'),
    midribThickness: readPositiveNumber(source, 'midribThickness'),
    margin: readPositiveNumber(source, 'margin'),
    cappingHeight: readPositiveNumber(source, 'cappingHeight'),
    droneCappingHeight: readPositiveNumber(source, 'droneCappingHeight'),
    queenCupWidth: readPositiveNumber(source, 'queenCupWidth'),
    queenCupDepth: readPositiveNumber(source, 'queenCupDepth'),
    foundationExtent: readFraction(source, 'foundationExtent'),
  };
}

/** Body length of a bee from the face to the tip of the abdomen, in millimetres. */
export function beeLength(bee: BeeDimensions): number {
  return bee.abdomenLength + bee.thoraxLength + bee.headLength;
}

export function parseDimensions(source: unknown): HiveDimensions {
  if (typeof source !== 'object' || source === null) {
    throw new Error('Invalid dimensions file: expected an object.');
  }

  const record = source as Record<string, unknown>;
  if (record.units !== 'millimetres') {
    throw new Error('Invalid dimensions file: units must be "millimetres".');
  }

  return {
    units: 'millimetres',
    frameRest: readFrameRest(readSubObject(record, 'frameRest')),
    broodBox: readBroodBox(readSubObject(record, 'broodBox')),
    broodFrame: readBroodFrame(readSubObject(record, 'broodFrame')),
    bottomBoard: readBottomBoard(readSubObject(record, 'bottomBoard')),
    landingBoard: readLandingBoard(readSubObject(record, 'landingBoard')),
    entranceReducer: readEntranceReducer(readSubObject(record, 'entranceReducer')),
    entranceCanopy: readEntranceCanopy(readSubObject(record, 'entranceCanopy')),
    queenExcluder: readQueenExcluder(readSubObject(record, 'queenExcluder')),
    superBox: readBroodBox(readSubObject(record, 'superBox')),
    superFrame: readBroodFrame(readSubObject(record, 'superFrame')),
    innerCover: readInnerCover(readSubObject(record, 'innerCover')),
    roof: readRoof(readSubObject(record, 'roof')),
    hardware: readHardware(readSubObject(record, 'hardware')),
    workerBee: readBee(readSubObject(record, 'workerBee')),
    droneBee: readBee(readSubObject(record, 'droneBee')),
    queenBee: readQueenBee(readSubObject(record, 'queenBee')),
    comb: readComb(readSubObject(record, 'comb')),
    frameRack: readFrameRack(readSubObject(record, 'frameRack')),
    inspection: readInspection(readSubObject(record, 'inspection')),
  };
}

export const dimensions: HiveDimensions = parseDimensions(rawDimensions);

export function millimetresToMetres(millimetres: number): number {
  return millimetres / MILLIMETRES_PER_METRE;
}

/** Measurements that describe a box holding frames side by side. */
export interface FrameLayout {
  frameCount: number;
  frameSpacing: number;
  /** Left-to-right internal width, across the frames. */
  internalWidth: number;
  /** Front-to-back internal depth, along the top bars. */
  internalDepth: number;
  topBarLength: number;
}

/**
 * External footprint of an open box, in millimetres. `length` is the
 * left-to-right size (the entrance side) and `width` the front-to-back depth.
 */
export function boxExternalSize(box: BroodBoxDimensions): Size3 {
  return {
    length: box.internalWidth + 2 * box.wallThickness,
    width: box.internalDepth + 2 * box.wallThickness,
    height: box.wallHeight,
  };
}

/** External footprint of an open box, in metres. */
export function boxExternalSizeMetres(box: BroodBoxDimensions): Size3 {
  const size = boxExternalSize(box);
  return {
    length: millimetresToMetres(size.length),
    width: millimetresToMetres(size.width),
    height: millimetresToMetres(size.height),
  };
}

/** External footprint of the open brood box, in millimetres. */
export function broodBoxExternalSize(box: BroodBoxDimensions): Size3 {
  return boxExternalSize(box);
}

/** External footprint of the open brood box, in metres. */
export function broodBoxExternalSizeMetres(box: BroodBoxDimensions): Size3 {
  return boxExternalSizeMetres(box);
}

/** Space taken by all frames sitting side by side at the configured spacing. */
export function framesSpan(layout: FrameLayout): number {
  return layout.frameCount * layout.frameSpacing;
}

/** Whether the configured frames fit inside the box. */
export function framesFit(layout: FrameLayout): boolean {
  return framesSpan(layout) <= layout.internalWidth;
}

/**
 * Whether the frame top bars, including the lugs that overlap the walls, fit
 * along the internal depth of the box.
 */
export function framesTopBarsFit(
  layout: FrameLayout,
  rebateDepth: number = dimensions.frameRest.rebateDepth,
): boolean {
  return layout.topBarLength <= layout.internalDepth + 2 * rebateDepth;
}

/** Height of the top bar top above the box bottom, in millimetres. */
export function frameTopInBox(
  box: BroodBoxDimensions,
  rest: FrameRestDimensions = dimensions.frameRest,
): number {
  return box.wallHeight - rest.beeSpace;
}

/** Height of the bottom bar bottom above the box bottom, in millimetres. */
export function frameBottomInBox(
  box: BroodBoxDimensions,
  rest: FrameRestDimensions = dimensions.frameRest,
): number {
  return frameTopInBox(box, rest) - box.frameHeight;
}

/** Height of the rebate shelf above the box bottom, in millimetres. */
export function rebateShelfInBox(
  box: BroodBoxDimensions,
  frame: BroodFrameDimensions,
  rest: FrameRestDimensions = dimensions.frameRest,
): number {
  return frameTopInBox(box, rest) - frame.lugThickness;
}

/** Offsets along the box width of the centre of every frame, in millimetres. */
export function frameCentres(layout: FrameLayout): number[] {
  const first = -((layout.frameCount - 1) * layout.frameSpacing) / 2;
  return Array.from(
    { length: layout.frameCount },
    (_, index) => first + index * layout.frameSpacing,
  );
}

/** Space taken by all brood frames sitting side by side at the configured spacing. */
export function broodFramesSpan(box: BroodBoxDimensions): number {
  return framesSpan(box);
}

/** Whether the configured brood frames fit inside the brood box. */
export function broodFramesFit(box: BroodBoxDimensions): boolean {
  return framesFit(box);
}

/** Whether the brood frame top bars fit along the internal depth, lugs included. */
export function broodFramesTopBarsFit(box: BroodBoxDimensions): boolean {
  return framesTopBarsFit(box);
}

/** Offsets along the box width of the centre of every brood frame, in millimetres. */
export function broodFrameCentres(box: BroodBoxDimensions): number[] {
  return frameCentres(box);
}

/** Space taken by all super frames sitting side by side at the configured spacing. */
export function superFramesSpan(box: SuperBoxDimensions): number {
  return framesSpan(box);
}

/** Offsets along the box width of the centre of every super frame, in millimetres. */
export function superFrameCentres(box: SuperBoxDimensions): number[] {
  return frameCentres(box);
}

/** Offsets along the box length of every queen excluder wire, in millimetres. */
export function queenExcluderWireCentres(excluder: QueenExcluderDimensions): number[] {
  const count = Math.floor((excluder.length - excluder.wireDiameter) / excluder.wirePitch) + 1;
  const first = -((count - 1) * excluder.wirePitch) / 2;
  return Array.from({ length: count }, (_, index) => first + index * excluder.wirePitch);
}

/** Offsets along the box width of every flat cross strap, in millimetres. */
export function queenExcluderStrapCentres(excluder: QueenExcluderDimensions): number[] {
  if (excluder.strapCount < 2) {
    throw new Error('The queen excluder needs at least two straps, one on each edge.');
  }
  const span = excluder.width - excluder.strapWidth;
  const spacing = span / (excluder.strapCount - 1);
  return Array.from({ length: excluder.strapCount }, (_, index) => -span / 2 + spacing * index);
}

/**
 * How far the entrance canopy's sheet drops from the front wall to its front
 * edge, from its projection and slope. In millimetres.
 */
export function entranceCanopyDrop(canopy: EntranceCanopyDimensions): number {
  return canopy.projection * Math.tan((canopy.slopeDegrees * Math.PI) / 180);
}

/**
 * Width of the entrance canopy: the sheet spans the box and its sides fold
 * down over the outside of the porch side panels. In millimetres.
 */
export function entranceCanopyWidth(
  canopy: EntranceCanopyDimensions,
  box: BroodBoxDimensions,
): number {
  return boxExternalSize(box).length + 2 * canopy.sheetThickness;
}

/**
 * Height of the roof's wooden frame, derived so the folded sheet reaches down
 * to the top of the super: the roof rests on the inner cover and its metal
 * skirts cover the tray from the super top up. In millimetres.
 */
export function roofFrameHeight(roof: RoofDimensions, innerCover: InnerCoverDimensions): number {
  return roof.height - roof.sheetThickness - innerCover.height;
}

/**
 * Distance from the bottom of the metal skirts (the roof origin) up to the
 * bottom of the wooden frame, which is the surface that rests on the inner
 * cover. In millimetres.
 */
export function roofFrameOffset(roof: RoofDimensions, innerCover: InnerCoverDimensions): number {
  return roof.height - roof.sheetThickness - roofFrameHeight(roof, innerCover);
}
