import {
  combCellSize,
  combFoundationTop,
  combGrid,
  combRowSpacing,
  SPRING_COLONY_SEED,
  springFrameRole,
  superCombGrid,
  type FrameFace,
  type FrameKind,
  type FrameRole,
} from './comb';
import { dimensions, type HiveDimensions } from './dimensions';
import { mulberry32 } from './random';

/**
 * The kind of bee standing on a comb. Phase 3 starts with the worker bee only;
 * drones and the queen arrive in later slices (SPEC §5).
 */
export type BeeType = 'worker';

/**
 * One worker standing on a comb face, in the face's normalised coordinates:
 * `u` runs across the comb from -1 (left) to 1 (right), `v` from -1 (bottom)
 * to 1 (top) and `heading` turns the body in the comb plane, in radians.
 * `scale` varies the size a little so the workers do not look stamped.
 */
export interface BeePlacement {
  readonly type: BeeType;
  readonly u: number;
  readonly v: number;
  readonly heading: number;
  readonly scale: number;
}

/** The workers on both faces of a frame, generated together from the seed. */
export interface FrameBees {
  readonly front: readonly BeePlacement[];
  readonly back: readonly BeePlacement[];
}

/**
 * How many workers stand on a comb face, by the job of the frame in the colony
 * (SPEC §5, PRD #79 R4.b). The central brood frames are crowded with about a
 * thousand workers per face; the stores frames, the side frames being drawn
 * and the super frames carry fewer, as a real colony does.
 */
const WORKERS_PER_FACE: Record<FrameRole | 'super', number> = {
  brood: 1000,
  stores: 500,
  side: 300,
  super: 250,
};

/** Jitter of a worker from its place on the packing grid, as a fraction. */
const JITTER = 0.6;
/** Keeps a body off the very edge of the comb, in normalised units. */
const EDGE_MARGIN = 0.03;
/** Small size variation, so the swarm does not look stamped. */
const SCALE_MIN = 0.9;
const SCALE_VARIATION = 0.18;

/**
 * Salt that keeps the worker stream independent from the comb cell stream for
 * the same frame and face, so bee jitter is not correlated with cell contents.
 */
const BEE_SEED_SALT = 0x1f83d9ab;

/** The colony role of a frame, with the super as its own role. */
function frameRole(
  kind: FrameKind,
  frameNumber: number,
  dimensionsInUse: HiveDimensions,
): FrameRole | 'super' {
  if (kind === 'super') {
    const count = dimensionsInUse.superBox.frameCount;
    if (!Number.isInteger(frameNumber) || frameNumber < 1 || frameNumber > count) {
      throw new Error(`Super frame ${frameNumber} is outside the super box.`);
    }
    return 'super';
  }
  return springFrameRole(frameNumber, dimensionsInUse);
}

/**
 * How many workers stand on one face of a frame (SPEC §5.2, R4.b). A brood
 * frame carries about a thousand, a stores frame five hundred, a side frame
 * being drawn three hundred and a super frame two hundred and fifty.
 */
export function beesPerFace(
  kind: FrameKind,
  frameNumber: number,
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  return WORKERS_PER_FACE[frameRole(kind, frameNumber, dimensionsInUse)];
}

/** The normalised bottom and top of the comb a frame's bees stand on. */
function faceVerticalRange(
  role: FrameRole | 'super',
  dimensionsInUse: HiveDimensions,
): { min: number; max: number } {
  // On a side frame the lower part is still smooth undrawn foundation, so its
  // workers stay on the new comb above the same limit the cells use (R2.b).
  return { min: role === 'side' ? combFoundationTop(dimensionsInUse) : -1, max: 1 };
}

/** Width divided by height of the part of a comb face its bees fill. */
function combFaceAspect(
  kind: FrameKind,
  role: FrameRole | 'super',
  dimensionsInUse: HiveDimensions,
): number {
  const grid = kind === 'super' ? superCombGrid(dimensionsInUse) : combGrid(dimensionsInUse);
  const cellSize = combCellSize('worker', dimensionsInUse);
  const width = grid.columns * cellSize;
  const height = grid.rows * combRowSpacing(cellSize);
  const { min, max } = faceVerticalRange(role, dimensionsInUse);
  return (width / height) * (2 / (max - min));
}

/**
 * Places `count` workers on a jittered grid that fills the face evenly without
 * the clumps a purely random scatter gives. The grid follows the face's aspect
 * so a wide comb gets more columns than rows. Every random value comes from the
 * seeded generator, so the same seed always gives the same swarm (ADR 0004).
 */
function placeWorkers(
  count: number,
  aspect: number,
  verticalMin: number,
  verticalMax: number,
  random: () => number,
): BeePlacement[] {
  const columns = Math.max(1, Math.round(Math.sqrt(count * aspect)));
  const rows = Math.max(1, Math.ceil(count / columns));
  const uStep = 2 / columns;
  const vStep = (verticalMax - verticalMin) / rows;

  const bees: BeePlacement[] = [];
  for (let index = 0; index < count; index += 1) {
    const row = Math.floor(index / columns);
    const column = index % columns;

    const jitteredU = -1 + (column + 0.5) * uStep + (random() - 0.5) * uStep * JITTER;
    const jitteredV = verticalMin + (row + 0.5) * vStep + (random() - 0.5) * vStep * JITTER;
    const u = Math.min(1 - EDGE_MARGIN, Math.max(-1 + EDGE_MARGIN, jitteredU));
    const v = Math.min(verticalMax - EDGE_MARGIN, Math.max(verticalMin + EDGE_MARGIN, jitteredV));

    bees.push({
      type: 'worker',
      u,
      v,
      heading: random() * Math.PI * 2,
      scale: SCALE_MIN + random() * SCALE_VARIATION,
    });
  }

  return bees;
}

/**
 * The workers on both faces of a frame, from the fixed spring colony and the
 * single spring seed (ADR 0004, SPEC §5.2). The central brood frames are
 * covered with about a thousand workers per face, the side frames and the
 * super frames hold fewer. Pure and deterministic: the same frame and seed
 * always give the same workers in the same places. Only workers exist in this
 * slice; drones and the queen come later.
 */
export function frameBees(
  kind: FrameKind,
  frameNumber: number,
  dimensionsInUse: HiveDimensions = dimensions,
): FrameBees {
  const role = frameRole(kind, frameNumber, dimensionsInUse);
  const count = WORKERS_PER_FACE[role];
  const aspect = combFaceAspect(kind, role, dimensionsInUse);
  const vertical = faceVerticalRange(role, dimensionsInUse);

  const makeFace = (face: FrameFace): readonly BeePlacement[] => {
    const faceSeed = face === 'back' ? 0x85ebca6b : 0x27d4eb2f;
    const kindSeed = kind === 'super' ? 0x5f3759df : 0;
    const seed =
      (SPRING_COLONY_SEED ^
        Math.imul(frameNumber, 0x9e3779b1) ^
        faceSeed ^
        kindSeed ^
        BEE_SEED_SALT) >>>
      0;
    return placeWorkers(count, aspect, vertical.min, vertical.max, mulberry32(seed));
  };

  return { front: makeFace('front'), back: makeFace('back') };
}
