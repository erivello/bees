import rawDimensions from '../../shared/dimensions.json';

export const MILLIMETRES_PER_METRE = 1000;

export interface BroodBoxDimensions {
  /** Internal left-to-right length, along the top bars. */
  internalLength: number;
  /** Internal front-to-back width, across the frames. */
  internalWidth: number;
  /** Height of the box walls above the bottom board. */
  wallHeight: number;
  wallThickness: number;
  frameCount: number;
  frameSpacing: number;
  frameWidth: number;
  frameHeight: number;
  topBarLength: number;
}

export interface BroodFrameDimensions {
  /** Vertical thickness of the top bar. */
  topBarThickness: number;
  /** Front-to-back depth of the top bar. */
  topBarDepth: number;
  /** Left-to-right thickness of the side bars. */
  sideBarThickness: number;
  /** Front-to-back depth of the side bars. */
  sideBarDepth: number;
  /** Vertical thickness of the bottom bar. */
  bottomBarThickness: number;
  /** Front-to-back depth of the bottom bar. */
  bottomBarDepth: number;
}

export interface BottomBoardDimensions {
  length: number;
  width: number;
  height: number;
  rimWidth: number;
  screenThickness: number;
  trayLength: number;
  trayWidth: number;
  trayHeight: number;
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
  openingWidth: number;
}

export interface HiveDimensions {
  units: 'millimetres';
  broodBox: BroodBoxDimensions;
  broodFrame: BroodFrameDimensions;
  bottomBoard: BottomBoardDimensions;
  landingBoard: LandingBoardDimensions;
  entranceReducer: EntranceReducerDimensions;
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

function readBroodBox(source: Record<string, unknown>): BroodBoxDimensions {
  return {
    internalLength: readPositiveNumber(source, 'internalLength'),
    internalWidth: readPositiveNumber(source, 'internalWidth'),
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
    sideBarThickness: readPositiveNumber(source, 'sideBarThickness'),
    sideBarDepth: readPositiveNumber(source, 'sideBarDepth'),
    bottomBarThickness: readPositiveNumber(source, 'bottomBarThickness'),
    bottomBarDepth: readPositiveNumber(source, 'bottomBarDepth'),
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
    openingWidth: readPositiveNumber(source, 'openingWidth'),
  };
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
    broodBox: readBroodBox(readSubObject(record, 'broodBox')),
    broodFrame: readBroodFrame(readSubObject(record, 'broodFrame')),
    bottomBoard: readBottomBoard(readSubObject(record, 'bottomBoard')),
    landingBoard: readLandingBoard(readSubObject(record, 'landingBoard')),
    entranceReducer: readEntranceReducer(readSubObject(record, 'entranceReducer')),
  };
}

export const dimensions: HiveDimensions = parseDimensions(rawDimensions);

export function millimetresToMetres(millimetres: number): number {
  return millimetres / MILLIMETRES_PER_METRE;
}

/** External footprint of the open brood box, in millimetres. */
export function broodBoxExternalSize(box: BroodBoxDimensions): Size3 {
  return {
    length: box.internalLength + 2 * box.wallThickness,
    width: box.internalWidth + 2 * box.wallThickness,
    height: box.wallHeight,
  };
}

/** External footprint of the open brood box, in metres. */
export function broodBoxExternalSizeMetres(box: BroodBoxDimensions): Size3 {
  const size = broodBoxExternalSize(box);
  return {
    length: millimetresToMetres(size.length),
    width: millimetresToMetres(size.width),
    height: millimetresToMetres(size.height),
  };
}

/** Space taken by all frames sitting side by side at the configured spacing. */
export function broodFramesSpan(box: BroodBoxDimensions): number {
  return box.frameCount * box.frameSpacing;
}

/** Whether the configured frames fit inside the brood box. */
export function broodFramesFit(box: BroodBoxDimensions): boolean {
  return broodFramesSpan(box) <= box.internalWidth;
}

/** Whether the frame top bars fit along the internal length of the box. */
export function broodFramesTopBarsFit(box: BroodBoxDimensions): boolean {
  return box.topBarLength <= box.internalLength;
}

/** Offsets along the box width of the centre of every brood frame, in millimetres. */
export function broodFrameCentres(box: BroodBoxDimensions): number[] {
  const first = -((box.frameCount - 1) * box.frameSpacing) / 2;
  return Array.from({ length: box.frameCount }, (_, index) => first + index * box.frameSpacing);
}
