import rawDimensions from '../../shared/dimensions.json';

export const MILLIMETRES_PER_METRE = 1000;

export interface BroodBoxDimensions {
  /** Internal left-to-right length, along the top bars. */
  internalLength: number;
  /** Internal front-to-back width, across the frames. */
  internalWidth: number;
  /** Height of the box walls above the floor. */
  wallHeight: number;
  wallThickness: number;
  floorThickness: number;
  frameCount: number;
  frameSpacing: number;
  frameWidth: number;
  frameHeight: number;
  topBarLength: number;
}

export interface HiveDimensions {
  units: 'millimetres';
  broodBox: BroodBoxDimensions;
}

export interface Size3 {
  length: number;
  width: number;
  height: number;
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
    floorThickness: readPositiveNumber(source, 'floorThickness'),
    frameCount: readPositiveInteger(source, 'frameCount'),
    frameSpacing: readPositiveNumber(source, 'frameSpacing'),
    frameWidth: readPositiveNumber(source, 'frameWidth'),
    frameHeight: readPositiveNumber(source, 'frameHeight'),
    topBarLength: readPositiveNumber(source, 'topBarLength'),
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

  const broodBox = record.broodBox;
  if (typeof broodBox !== 'object' || broodBox === null) {
    throw new Error('Invalid dimensions file: broodBox is missing.');
  }

  return {
    units: 'millimetres',
    broodBox: readBroodBox(broodBox as Record<string, unknown>),
  };
}

export const dimensions: HiveDimensions = parseDimensions(rawDimensions);

export function millimetresToMetres(millimetres: number): number {
  return millimetres / MILLIMETRES_PER_METRE;
}

/** External footprint of the brood box, floor included, in millimetres. */
export function broodBoxExternalSize(box: BroodBoxDimensions): Size3 {
  return {
    length: box.internalLength + 2 * box.wallThickness,
    width: box.internalWidth + 2 * box.wallThickness,
    height: box.wallHeight + box.floorThickness,
  };
}

/** External footprint of the brood box, floor included, in metres. */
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
