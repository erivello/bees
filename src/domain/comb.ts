import { dimensions, type HiveDimensions } from './dimensions';
import { mulberry32 } from './random';

/**
 * What a single open cell shows, or how its opening is closed. Brood frames
 * carry eggs and larvae lying at the bottom of open cells, cells packed with
 * pollen in several colours, nectar, capped worker brood, capped drone brood
 * with domed cappings, and a few empty queen cups hanging from the lower edge.
 * Outer frames being drawn show new comb above smooth undrawn foundation.
 */
export type CellContent =
  | 'empty'
  | 'egg'
  | 'youngLarva'
  | 'matureLarva'
  | 'cappedBrood'
  | 'droneBrood'
  | 'queenCup'
  | 'pollenAmber'
  | 'pollenOlive'
  | 'pollenRust'
  | 'nectar'
  | 'honey'
  | 'undrawnFoundation';

/**
 * Every cell content the renderer must be able to draw. The Record makes the
 * list exhaustive: adding a `CellContent` without listing it here fails to
 * compile instead of silently dropping the content.
 */
const CELL_CONTENTS_BY_NAME: Record<CellContent, true> = {
  empty: true,
  egg: true,
  youngLarva: true,
  matureLarva: true,
  cappedBrood: true,
  droneBrood: true,
  queenCup: true,
  pollenAmber: true,
  pollenOlive: true,
  pollenRust: true,
  nectar: true,
  honey: true,
  undrawnFoundation: true,
};

export const CELL_CONTENTS: readonly CellContent[] = Object.keys(
  CELL_CONTENTS_BY_NAME,
) as CellContent[];

/** Whether a value read back from a mesh is one of the known cell contents. */
export function isCellContent(value: unknown): value is CellContent {
  return typeof value === 'string' && (CELL_CONTENTS as readonly string[]).includes(value);
}

/** The pollen colours the bees store around the brood nest. */
export const POLLEN_CONTENTS = ['pollenAmber', 'pollenOlive', 'pollenRust'] as const;
export type PollenContent = (typeof POLLEN_CONTENTS)[number];

/** The job a brood-box frame has in the spring colony layout (PRD #50, R2). */
export type FrameRole = 'brood' | 'stores' | 'side';

/** Whether a frame hangs in the brood box or in the super (PRD #50, R3, R8). */
export type FrameKind = 'brood' | 'super';

/** Whether a cell is built to the worker or the drone size (SPEC §3.2). */
export type BroodCellKind = 'worker' | 'drone';

/** The two faces of a comb, seen from either side of the frame. */
export type FrameFace = 'front' | 'back';

/**
 * How old the wax of a comb face is (R7), from 0 to 1. Fresh new comb is still
 * near white; the oldest comb has been darkened to brown by generations of
 * cocoons. The colony state decides the age and the renderer only turns it into
 * a colour (ADR 0004).
 */
export type WaxAge = number;

/**
 * Named points on the wax-age scale the spring colony and, later, the supers
 * use (R7). They order the wax from fresh to old: new comb near white, young
 * super comb light yellow, older brood-box wax amber and the oldest brood wax
 * brown. The renderer maps them to RGB and tunes the actual colours in one
 * place.
 */
export const WAX_AGE = {
  /** New comb on the side frames being drawn: still near white. */
  newComb: 0,
  /** Young comb in a super: light yellow (used once supers carry comb). */
  superComb: 0.25,
  /** Older brood-box wax away from the nest centre: amber. */
  outerBrood: 0.6,
  /** The oldest, cocoon-stained brood combs at the nest centre: brown. */
  oldBrood: 1,
} as const;

/** One face of a comb, row-major from the top row down. */
export interface Comb {
  readonly columns: number;
  readonly rows: number;
  /** How old the wax on this face is (R7), from the colony state. */
  readonly waxAge: WaxAge;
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

// Layout tuning for the spring combs. These are not hive measures, so they stay
// in code next to the other nest boundaries they shape.
const QUEEN_CUP_COUNT = 3;
const QUEEN_CUP_BAND = 0.06;
const DRONE_MAX_VERTICAL = -0.3;
const DRONE_MIN_HORIZONTAL = 0.45;
const DRONE_EDGE_THRESHOLD = 0.62;
const DRONE_SIDE_WEIGHT = 0.8;
const DRONE_JITTER = 0.12;
const FOUNDATION_JITTER = 0.08;

// Super combs are drawn and mostly empty: a little capped honey along the top
// of every frame and, on the central frames only, a patch of fresh nectar
// (PRD #50, R3). They never hold brood.
const SUPER_CENTRE_BAND = 1 / 3;
const SUPER_HONEY_TOP = 0.7;
const SUPER_HONEY_JITTER = 0.06;
const SUPER_NECTAR_WIDTH = 0.55;
const SUPER_NECTAR_HEIGHT = 0.42;
const SUPER_NECTAR_CENTRE_Y = -0.02;
const SUPER_NECTAR_JITTER = 0.08;

/**
 * Vertical pitch between honeycomb rows for a cell of the given size, in the
 * same unit as the size. Shared by the domain grid and the renderer so the two
 * cannot drift apart.
 */
export function combRowSpacing(cellSize: number): number {
  return cellSize * (Math.sqrt(3) / 2);
}

/**
 * Across-the-flats size of a worker or drone cell, read from the shared
 * dimensions (SPEC §3.2, R5.b). Worker cells are about 5.4 mm and drone cells
 * about 6.4 mm.
 */
export function combCellSize(
  kind: BroodCellKind,
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  return kind === 'drone' ? dimensionsInUse.comb.droneCellSize : dimensionsInUse.comb.cellSize;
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

/**
 * The age of the wax on a brood-box comb face, from the colony layout (R7): the
 * side frames being drawn carry fresh new comb, the stores frames older amber
 * wax and the brood frames range from amber at their edges to the oldest brown
 * at the nest centre, where cocoons have stained the wax. Deterministic from the
 * frame number alone, like the rest of the colony state (ADR 0004).
 */
export function broodBoxWaxAge(
  frameNumber: number,
  dimensionsInUse: HiveDimensions = dimensions,
): WaxAge {
  const role = springFrameRole(frameNumber, dimensionsInUse);
  if (role === 'side') {
    return WAX_AGE.newComb;
  }
  if (role === 'stores') {
    return WAX_AGE.outerBrood;
  }

  // Spread the brood frames across the scale so the ones nearest the nest
  // centre, where the oldest cocoons sit, are the darkest.
  const broodNumbers = springColony(dimensionsInUse)
    .roles.map((frameRole, index) => (frameRole === 'brood' ? index + 1 : 0))
    .filter((number) => number > 0);
  const first = broodNumbers[0] ?? frameNumber;
  const last = broodNumbers[broodNumbers.length - 1] ?? frameNumber;
  const halfSpan = (last - first) / 2;
  const distance = halfSpan <= 0 ? 0 : Math.abs(frameNumber - (first + last) / 2) / halfSpan;
  return WAX_AGE.oldBrood + (WAX_AGE.outerBrood - WAX_AGE.oldBrood) * distance;
}

/**
 * The top of the new comb on a side frame being drawn, in the same normalised
 * vertical range as the comb cells: below it lies smooth undrawn foundation.
 * The colony state gives the extent (R2.b, R7), so the bees use it too.
 */
export function combFoundationTop(dimensionsInUse: HiveDimensions = dimensions): number {
  return -1 + 2 * dimensionsInUse.comb.foundationExtent;
}

/**
 * The seed of one frame face, from the colony's single seed: each frame, box
 * and face gets its own random stream (ADR 0004).
 */
export function frameFaceSeed(
  kind: FrameKind,
  frameNumber: number,
  face: FrameFace,
  colonySeed: number = SPRING_COLONY_SEED,
): number {
  const faceSeed = face === 'back' ? 0x85ebca6b : 0x27d4eb2f;
  const kindSeed = kind === 'super' ? 0x5f3759df : 0;
  return (colonySeed ^ Math.imul(frameNumber, 0x9e3779b1) ^ faceSeed ^ kindSeed) >>> 0;
}

/** Width and height of the cells of one comb face, in millimetres. */
export function combFaceSize(
  kind: FrameKind,
  dimensionsInUse: HiveDimensions = dimensions,
): { width: number; height: number } {
  const grid = kind === 'super' ? superCombGrid(dimensionsInUse) : combGrid(dimensionsInUse);
  const cellSize = combCellSize('worker', dimensionsInUse);
  return { width: grid.columns * cellSize, height: grid.rows * combRowSpacing(cellSize) };
}

/** How far a cell's capping stands out of the plane of the openings, in millimetres. */
export function cappingRise(
  content: CellContent,
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  const { cappingHeight, droneCappingHeight, wallThickness } = dimensionsInUse.comb;
  switch (content) {
    case 'cappedBrood':
    case 'honey':
      return Math.max(0, cappingHeight - wallThickness);
    case 'droneBrood':
      return Math.max(0, droneCappingHeight - wallThickness);
    default:
      return 0;
  }
}

/**
 * The content of the cell under a point of a comb face, in millimetres from the
 * centre of the face: `x` to the right and `y` up, on the same staggered grid
 * the renderer draws.
 */
export function combContentAt(
  comb: Comb,
  x: number,
  y: number,
  dimensionsInUse: HiveDimensions = dimensions,
): CellContent {
  const { row, column } = combCellUnder(comb, x, y, dimensionsInUse);
  return comb.cells[row * comb.columns + column] ?? 'empty';
}

/**
 * How much of the comb around a point holds one content, from 0 to 1: the share
 * of the cells up to `reach` rows and columns away from the one under the point.
 * Cells beyond the edge of the comb count as holding something else.
 */
export function combContentShare(
  comb: Comb,
  content: CellContent,
  x: number,
  y: number,
  reach: number,
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  const { row, column } = combCellUnder(comb, x, y, dimensionsInUse);
  const lastRow = Math.min(comb.rows - 1, row + reach);
  const lastColumn = Math.min(comb.columns - 1, column + reach);
  let found = 0;
  for (let near = Math.max(0, row - reach); near <= lastRow; near += 1) {
    for (let beside = Math.max(0, column - reach); beside <= lastColumn; beside += 1) {
      if (comb.cells[near * comb.columns + beside] === content) found += 1;
    }
  }
  return found / (2 * reach + 1) ** 2;
}

/** The cell under a point of a comb face, or the nearest one to a point outside. */
function combCellUnder(
  comb: Comb,
  x: number,
  y: number,
  dimensionsInUse: HiveDimensions,
): { row: number; column: number } {
  const cellSize = combCellSize('worker', dimensionsInUse);
  const clamp = (value: number, count: number): number =>
    Math.min(count - 1, Math.max(0, Math.round(value)));
  const row = clamp((comb.rows - 1) / 2 - y / combRowSpacing(cellSize), comb.rows);
  const column = clamp(x / cellSize + (comb.columns - 1) / 2 - (row % 2) * 0.5, comb.columns);
  return { row, column };
}

/** The position in `comb.cells` of the cell under a point, in millimetres on the face. */
export function combCellIndex(
  comb: Comb,
  point: { readonly x: number; readonly y: number },
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  const { row, column } = combCellUnder(comb, point.x, point.y, dimensionsInUse);
  return row * comb.columns + column;
}

/** The middle of a cell, in millimetres from the centre of the face. */
export function combCellCentre(
  comb: Comb,
  index: number,
  dimensionsInUse: HiveDimensions = dimensions,
): { x: number; y: number } {
  const cellSize = combCellSize('worker', dimensionsInUse);
  const row = Math.floor(index / comb.columns);
  const column = index % comb.columns;
  return {
    x: (column + (row % 2) * 0.5 - (comb.columns - 1) / 2) * cellSize,
    y: ((comb.rows - 1) / 2 - row) * combRowSpacing(cellSize),
  };
}

/** How many cells one comb face holds, from the frame and comb measures. */
function combGridFor(
  box: { frameWidth: number; frameHeight: number },
  frame: { sideBarThickness: number; topBarThickness: number; bottomBarThickness: number },
  dimensionsInUse: HiveDimensions,
): {
  columns: number;
  rows: number;
} {
  const cellSize = combCellSize('worker', dimensionsInUse);
  const { comb } = dimensionsInUse;
  const width = box.frameWidth - 2 * frame.sideBarThickness - 2 * comb.margin;
  const height =
    box.frameHeight - frame.topBarThickness - frame.bottomBarThickness - 2 * comb.margin;
  const rowSpacing = combRowSpacing(cellSize);
  return {
    columns: Math.max(1, Math.floor(width / cellSize)),
    rows: Math.max(1, Math.floor(height / rowSpacing)),
  };
}

/** How many cells one brood comb face holds, from the frame and comb measures. */
export function combGrid(dimensionsInUse: HiveDimensions = dimensions): {
  columns: number;
  rows: number;
} {
  const { broodBox, broodFrame } = dimensionsInUse;
  return combGridFor(broodBox, broodFrame, dimensionsInUse);
}

/** How many cells one super comb face holds, from the frame and comb measures. */
export function superCombGrid(dimensionsInUse: HiveDimensions = dimensions): {
  columns: number;
  rows: number;
} {
  const { superBox, superFrame } = dimensionsInUse;
  return combGridFor(superBox, superFrame, dimensionsInUse);
}

/**
 * The content of every cell of one brood frame face (R1, ADR 0004). Pure and
 * deterministic: it depends only on the frame number, the face and the single
 * spring seed, never on the selected month or weather. The six central brood
 * frames show the brood nest in the centre, with capped worker brood in the
 * middle and, moving outwards as the queen lays, mature and young larvae and
 * then the eggs, a ring of pollen in several colours around it, nectar under
 * the honey in the upper part, empty cells around the nest, drone brood with
 * domed cappings towards the lower edges and a few empty queen cups hanging
 * from the bottom edge; the stores frames hold honey above empty cells; the
 * side frames being drawn have new comb above smooth undrawn foundation.
 */
export function broodComb(
  frameNumber: number,
  face: FrameFace,
  dimensionsInUse: HiveDimensions = dimensions,
): Comb {
  const role = springFrameRole(frameNumber, dimensionsInUse);
  const { columns, rows } = combGrid(dimensionsInUse);

  const random = mulberry32(frameFaceSeed('brood', frameNumber, face));

  // Empty queen cups hang from the bottom edge of the brood combs (R2.c).
  // Choosing their cells up front guarantees a few on every brood face, and
  // only brood frames ever get them.
  const queenCups = role === 'brood' ? queenCupCells(rows, columns, random) : new Set<number>();

  // On a side frame the lower part is still smooth foundation and only the
  // upper part carries new comb (R2.b).
  const foundationTop = combFoundationTop(dimensionsInUse);

  const cells: CellContent[] = [];
  for (let row = 0; row < rows; row += 1) {
    const vertical = 1 - ((row + 0.5) / rows) * 2;
    for (let column = 0; column < columns; column += 1) {
      const index = row * columns + column;
      if (queenCups.has(index)) {
        cells.push('queenCup');
        continue;
      }
      const horizontal = ((column + 0.5) / columns) * 2 - 1;
      cells.push(cellContent(role, horizontal, vertical, foundationTop, random));
    }
  }

  return { columns, rows, waxAge: broodBoxWaxAge(frameNumber, dimensionsInUse), cells };
}

/** The cells on the bottom edge of a brood comb that carry an empty queen cup. */
function queenCupCells(rows: number, columns: number, random: () => number): Set<number> {
  const bottomRows = Math.max(2, Math.round(rows * QUEEN_CUP_BAND));
  const firstRow = Math.max(0, rows - bottomRows);
  const candidates: number[] = [];
  for (let row = firstRow; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      candidates.push(row * columns + column);
    }
  }

  // A seeded shuffle picks a handful of bottom-edge cells without repeating.
  const picks = new Set<number>();
  const wanted = Math.min(candidates.length, QUEEN_CUP_COUNT);
  for (let pick = 0; pick < wanted; pick += 1) {
    const at = Math.floor(random() * candidates.length);
    const [chosen] = candidates.splice(at, 1);
    if (chosen !== undefined) {
      picks.add(chosen);
    }
  }
  return picks;
}

/** One of the pollen colours stored around the brood nest. */
function pollenContent(random: () => number): PollenContent {
  const index = Math.floor(random() * POLLEN_CONTENTS.length);
  return POLLEN_CONTENTS[index] ?? 'pollenAmber';
}

/** The content of one cell from its normalised position on the comb face. */
function cellContent(
  role: FrameRole,
  horizontal: number,
  vertical: number,
  foundationTop: number,
  random: () => number,
): CellContent {
  // A seeded jitter roughens every boundary, so the two faces of a comb are
  // similar but never identical cell by cell (R4).
  const jitter = random() - 0.5;

  if (role === 'side') {
    // New comb above, smooth undrawn foundation below (R2.b).
    return vertical < foundationTop + jitter * FOUNDATION_JITTER ? 'undrawnFoundation' : 'empty';
  }

  if (role === 'stores') {
    return vertical > -0.05 + jitter * 0.2 ? 'honey' : 'empty';
  }

  // Brood frames. Honey closes the top of the comb, open nectar sits just
  // below it, and the brood nest is an oval with the oldest stage, capped
  // worker brood, in the middle; the queen lays outwards, so mature and young
  // larvae and then the eggs ring it. A ring of pollen in several colours
  // surrounds the nest.
  if (vertical > 0.7 + jitter * 0.08) {
    return 'honey';
  }
  if (vertical > 0.58 + jitter * 0.08) {
    return 'nectar';
  }

  // Drone brood with domed cappings fills the lower outer edges (R2.a).
  if (
    vertical < DRONE_MAX_VERTICAL &&
    Math.abs(horizontal) > DRONE_MIN_HORIZONTAL &&
    -vertical +
      (Math.abs(horizontal) - DRONE_MIN_HORIZONTAL) * DRONE_SIDE_WEIGHT +
      jitter * DRONE_JITTER >
      DRONE_EDGE_THRESHOLD
  ) {
    return 'droneBrood';
  }

  const nestX = horizontal / 0.66;
  const nestY = (vertical + 0.02) / 0.54;
  const radius = Math.hypot(nestX, nestY) + jitter * 0.05;

  if (radius < 0.72) {
    return 'cappedBrood';
  }
  if (radius < 0.82) {
    return 'matureLarva';
  }
  if (radius < 0.9) {
    return 'youngLarva';
  }
  if (radius < 1.0) {
    return 'egg';
  }
  if (radius < 1.22 + jitter * 0.1) {
    return pollenContent(random);
  }
  return 'empty';
}

/**
 * The content of every cell of one super frame face (R1, R3, ADR 0004). Pure
 * and deterministic like the brood comb: super combs are drawn from previous
 * seasons and mostly empty, with a little capped honey along the top of every
 * frame and fresh nectar in the central frames. The queen cannot reach above
 * the excluder, so no super frame ever holds eggs, larvae, brood or queen cups.
 */
export function superComb(
  frameNumber: number,
  face: FrameFace,
  dimensionsInUse: HiveDimensions = dimensions,
): Comb {
  const count = dimensionsInUse.superBox.frameCount;
  if (!Number.isInteger(frameNumber) || frameNumber < 1 || frameNumber > count) {
    throw new Error(`Super frame ${frameNumber} is outside the super box.`);
  }

  const { columns, rows } = superCombGrid(dimensionsInUse);
  const random = mulberry32(frameFaceSeed('super', frameNumber, face));

  // Only the frames over the middle of the box gather fresh nectar (R3).
  const span = (count - 1) / 2;
  const centre = span === 0 ? 0 : (frameNumber - 1 - span) / span;
  const central = Math.abs(centre) <= SUPER_CENTRE_BAND + 1e-9;

  const cells: CellContent[] = [];
  for (let row = 0; row < rows; row += 1) {
    const vertical = 1 - ((row + 0.5) / rows) * 2;
    for (let column = 0; column < columns; column += 1) {
      const horizontal = ((column + 0.5) / columns) * 2 - 1;
      cells.push(superCellContent(central, horizontal, vertical, random));
    }
  }

  // Super comb is young wax, light yellow (R7).
  return { columns, rows, waxAge: WAX_AGE.superComb, cells };
}

/** The content of one super cell from its normalised position on the comb face. */
function superCellContent(
  central: boolean,
  horizontal: number,
  vertical: number,
  random: () => number,
): CellContent {
  const jitter = random() - 0.5;

  // A little capped honey closes the top of every super comb (R3).
  if (vertical > SUPER_HONEY_TOP + jitter * SUPER_HONEY_JITTER) {
    return 'honey';
  }

  // The central frames gather a patch of fresh nectar in the middle (R3).
  if (central) {
    const nestX = horizontal / SUPER_NECTAR_WIDTH;
    const nestY = (vertical - SUPER_NECTAR_CENTRE_Y) / SUPER_NECTAR_HEIGHT;
    const radius = Math.hypot(nestX, nestY) + jitter * SUPER_NECTAR_JITTER;
    if (radius < 1) {
      return 'nectar';
    }
  }

  return 'empty';
}

/** The content at a cell, row-major from the top, throwing when out of range. */
export function cellAt(comb: Comb, column: number, row: number): CellContent {
  if (column < 0 || column >= comb.columns || row < 0 || row >= comb.rows) {
    throw new Error(`Cell (${column}, ${row}) is outside the comb.`);
  }
  return comb.cells[row * comb.columns + column] as CellContent;
}
