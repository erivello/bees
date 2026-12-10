import { dimensions, type HiveDimensions } from './dimensions';

/**
 * What a single cell shows in this first spring slice. The full set of
 * contents (eggs, larvae, pollen, nectar, drone brood, queen cups) arrives in
 * the later phase 2 tickets; here only the simplest kinds need to be told
 * apart (empty, capped brood, capped honey).
 */
export type CellContent = 'empty' | 'capped' | 'honey';

/** The job a brood-box frame has in the spring colony layout (PRD #50, R2). */
export type FrameRole = 'brood' | 'stores' | 'side';

/** The two faces of a comb, seen from either side of the frame. */
export type FrameFace = 'front' | 'back';

/** One face of a comb, row-major from the top row down. */
export interface Comb {
  readonly columns: number;
  readonly rows: number;
  /** `columns × rows` cells, top row first, left to right. */
  readonly cells: readonly CellContent[];
}

/** The fixed spring colony: frame roles only, no month or weather input. */
export interface SpringColony {
  /** One role per brood-box frame, numbered from the left of the entrance. */
  readonly roles: readonly FrameRole[];
}

/**
 * The one seed of the spring colony (ADR 0004). It never changes with the
 * month or the weather: in phase 2 the selected season only drives sky and
 * light (SPEC §4.1, §7.2), so the comb is identical whatever the user picks.
 */
export const SPRING_COLONY_SEED = 0x51a9c0de;

/** A deterministic pseudo-random generator, so a seed always gives one comb. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Vertical pitch between honeycomb rows for a cell of the given size, in the
 * same unit as the size. Shared by the domain grid and the renderer so the two
 * cannot drift apart.
 */
export function combRowSpacing(cellSize: number): number {
  return cellSize * (Math.sqrt(3) / 2);
}

/**
 * The strong expanding spring colony of the brood box, side to side (R2): a
 * side frame being drawn, a stores frame, six brood frames in the centre, a
 * stores frame and the other side frame being drawn. Numbered from the left
 * looking at the entrance.
 */
export function springColony(dimensionsInUse: HiveDimensions = dimensions): SpringColony {
  const count = dimensionsInUse.broodBox.frameCount;
  const roles: FrameRole[] = Array.from({ length: count }, (_, index) => {
    if (index === 0 || index === count - 1) {
      return 'side';
    }
    if (index === 1 || index === count - 2) {
      return 'stores';
    }
    return 'brood';
  });

  return { roles };
}

/** The role of a brood-box frame, numbered from 1 from the left. */
export function springFrameRole(
  frameNumber: number,
  dimensionsInUse: HiveDimensions = dimensions,
): FrameRole {
  const { roles } = springColony(dimensionsInUse);
  const role = roles[frameNumber - 1];
  if (role === undefined) {
    throw new Error(`Frame ${frameNumber} is outside the brood box.`);
  }
  return role;
}

/** How many cells one comb face holds, from the frame and comb measures. */
export function combGrid(dimensionsInUse: HiveDimensions = dimensions): {
  columns: number;
  rows: number;
} {
  const { broodBox, broodFrame, comb } = dimensionsInUse;
  const width = broodBox.frameWidth - 2 * broodFrame.sideBarThickness - 2 * comb.margin;
  const height =
    broodBox.frameHeight -
    broodFrame.topBarThickness -
    broodFrame.bottomBarThickness -
    2 * comb.margin;
  const rowSpacing = combRowSpacing(comb.cellSize);
  return {
    columns: Math.max(1, Math.floor(width / comb.cellSize)),
    rows: Math.max(1, Math.floor(height / rowSpacing)),
  };
}

/**
 * The content of every cell of one brood frame face (R1, ADR 0004). Pure and
 * deterministic: it depends only on the frame number, the face and the single
 * spring seed, never on the selected month or weather. The six central brood
 * frames show capped brood in the centre, honey in the upper part and empty
 * cells around and below; the stores frames hold honey above empty cells; the
 * side frames being drawn are still almost entirely empty.
 */
export function broodComb(
  frameNumber: number,
  face: FrameFace,
  dimensionsInUse: HiveDimensions = dimensions,
): Comb {
  const role = springFrameRole(frameNumber, dimensionsInUse);
  const { columns, rows } = combGrid(dimensionsInUse);

  const faceSeed = face === 'back' ? 0x85ebca6b : 0x27d4eb2f;
  const seed = (SPRING_COLONY_SEED ^ Math.imul(frameNumber, 0x9e3779b1) ^ faceSeed) >>> 0;
  const random = mulberry32(seed);

  const cells: CellContent[] = [];
  for (let row = 0; row < rows; row += 1) {
    const vertical = 1 - ((row + 0.5) / rows) * 2;
    for (let column = 0; column < columns; column += 1) {
      const horizontal = ((column + 0.5) / columns) * 2 - 1;
      cells.push(cellContent(role, horizontal, vertical, random));
    }
  }

  return { columns, rows, cells };
}

/** The content of one cell from its normalised position on the comb face. */
function cellContent(
  role: FrameRole,
  horizontal: number,
  vertical: number,
  random: () => number,
): CellContent {
  const noise = random() - 0.5;

  if (role === 'side') {
    // Partly drawn comb (new wax above, foundation below) arrives in a later
    // phase 2 ticket; in this slice the side frames stay empty.
    return 'empty';
  }

  if (role === 'stores') {
    return vertical > -0.1 + noise * 0.2 ? 'honey' : 'empty';
  }

  // Brood frames: honey along the top, capped brood in a central oval whose
  // edge is roughened by the seeded noise, empty cells in the rest.
  if (vertical > 0.55 + noise * 0.12) {
    return 'honey';
  }

  const brood =
    (horizontal * horizontal) / (0.62 * 0.62) +
    ((vertical + 0.08) * (vertical + 0.08)) / (0.5 * 0.5);
  return brood < 1 + noise * 0.3 ? 'capped' : 'empty';
}

/** The content at a cell, row-major from the top, throwing when out of range. */
export function cellAt(comb: Comb, column: number, row: number): CellContent {
  if (column < 0 || column >= comb.columns || row < 0 || row >= comb.rows) {
    throw new Error(`Cell (${column}, ${row}) is outside the comb.`);
  }
  return comb.cells[row * comb.columns + column] as CellContent;
}
