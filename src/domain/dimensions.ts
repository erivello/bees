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
  /** How far the tray slides out of the bottom board, along the hive's width. */
  traySlideDistance: number;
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

export interface QueenExcluderDimensions {
  length: number;
  width: number;
  thickness: number;
  rimWidth: number;
  barWidth: number;
  barCount: number;
}

export type SuperBoxDimensions = BroodBoxDimensions;

export type SuperFrameDimensions = BroodFrameDimensions;

export interface InnerCoverDimensions {
  length: number;
  width: number;
  thickness: number;
  holeSize: number;
}

export interface RoofDimensions {
  length: number;
  width: number;
  height: number;
  sheetThickness: number;
}

export interface InspectionDimensions {
  /** Gap between the hive side and the nearest component set down beside it. */
  restClearance: number;
  /** Gap between components resting side by side beside the hive. */
  restSpacing: number;
  /** How high a component is lifted while it is moved on or off the hive. */
  liftHeight: number;
}

export interface HiveDimensions {
  units: 'millimetres';
  broodBox: BroodBoxDimensions;
  broodFrame: BroodFrameDimensions;
  bottomBoard: BottomBoardDimensions;
  landingBoard: LandingBoardDimensions;
  entranceReducer: EntranceReducerDimensions;
  queenExcluder: QueenExcluderDimensions;
  superBox: SuperBoxDimensions;
  superFrame: SuperFrameDimensions;
  innerCover: InnerCoverDimensions;
  roof: RoofDimensions;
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
    traySlideDistance: readPositiveNumber(source, 'traySlideDistance'),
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

function readQueenExcluder(source: Record<string, unknown>): QueenExcluderDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    thickness: readPositiveNumber(source, 'thickness'),
    rimWidth: readPositiveNumber(source, 'rimWidth'),
    barWidth: readPositiveNumber(source, 'barWidth'),
    barCount: readPositiveInteger(source, 'barCount'),
  };
}

function readInnerCover(source: Record<string, unknown>): InnerCoverDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    thickness: readPositiveNumber(source, 'thickness'),
    holeSize: readPositiveNumber(source, 'holeSize'),
  };
}

function readRoof(source: Record<string, unknown>): RoofDimensions {
  return {
    length: readPositiveNumber(source, 'length'),
    width: readPositiveNumber(source, 'width'),
    height: readPositiveNumber(source, 'height'),
    sheetThickness: readPositiveNumber(source, 'sheetThickness'),
  };
}

function readInspection(source: Record<string, unknown>): InspectionDimensions {
  return {
    restClearance: readPositiveNumber(source, 'restClearance'),
    restSpacing: readPositiveNumber(source, 'restSpacing'),
    liftHeight: readPositiveNumber(source, 'liftHeight'),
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
    queenExcluder: readQueenExcluder(readSubObject(record, 'queenExcluder')),
    superBox: readBroodBox(readSubObject(record, 'superBox')),
    superFrame: readBroodFrame(readSubObject(record, 'superFrame')),
    innerCover: readInnerCover(readSubObject(record, 'innerCover')),
    roof: readRoof(readSubObject(record, 'roof')),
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
  internalWidth: number;
  internalLength: number;
  topBarLength: number;
}

/** External footprint of an open box, in millimetres. */
export function boxExternalSize(box: BroodBoxDimensions): Size3 {
  return {
    length: box.internalLength + 2 * box.wallThickness,
    width: box.internalWidth + 2 * box.wallThickness,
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

/** Whether the frame top bars fit along the internal length of the box. */
export function framesTopBarsFit(layout: FrameLayout): boolean {
  return layout.topBarLength <= layout.internalLength;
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

/** Whether the brood frame top bars fit along the internal length of the box. */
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

/** Offsets along the width of every queen excluder bar, in millimetres. */
export function queenExcluderBarCentres(excluder: QueenExcluderDimensions): number[] {
  const usableWidth = excluder.width - 2 * excluder.rimWidth;
  const spacing = usableWidth / excluder.barCount;
  return Array.from(
    { length: excluder.barCount },
    (_, index) => -usableWidth / 2 + spacing * (index + 0.5),
  );
}
