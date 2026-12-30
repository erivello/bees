import {
  broodComb,
  cappingRise,
  combContentAt,
  combFaceSize,
  combFoundationTop,
  frameFaceSeed,
  SPRING_COLONY_SEED,
  springFrameRole,
  superComb,
  type Comb,
  type FrameFace,
  type FrameKind,
  type FrameRole,
} from './comb';
import { dimensions, workerBeeLength, type HiveDimensions } from './dimensions';
import { mulberry32 } from './random';

/**
 * The kind of bee standing on a comb. Phase 3 starts with the worker bee only;
 * drones and the queen arrive in later slices (SPEC §5).
 */
export type BeeType = 'worker';

/**
 * One worker standing on a comb face, in the face's normalised coordinates:
 * `u` runs across the comb from -1 (left) to 1 (right), `v` from -1 (bottom)
 * to 1 (top) and `heading` turns the body in the comb plane, in radians, from
 * facing right (0) towards facing down (a quarter turn).
 */
export interface BeePlacement {
  readonly type: BeeType;
  readonly u: number;
  readonly v: number;
  readonly heading: number;
  /** Small size variation, so the workers do not look stamped. */
  readonly scale: number;
  /** How far the cappings under the bee lift it off the cell openings, in millimetres. */
  readonly rise: number;
}

/** The workers on both faces of a frame, generated together from the seed. */
export interface FrameBees {
  readonly front: readonly BeePlacement[];
  readonly back: readonly BeePlacement[];
}

/**
 * How many workers stand on a comb face, by the job of the frame in the colony
 * (SPEC §5.2, PRD #79 R4.b). The central brood frames are crowded with about a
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
const SCALE_MIN = 0.94;
const SCALE_VARIATION = 0.1;
/**
 * How many headings a worker tries before settling for the one that overlaps
 * its neighbours least: crowded bees brush past each other, they do not stand
 * inside one another.
 */
const HEADING_TRIES = 8;
/** How many rows of the packing grid a body can reach across. */
const NEAR_ROWS = 2;
/** Points along the body, as fractions of its half length, that rest on the comb. */
const BODY_POINTS = [-0.6, 0, 0.6] as const;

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
  return kind === 'super' ? 'super' : springFrameRole(frameNumber, dimensionsInUse);
}

/** How many workers stand on one face of a frame (SPEC §5.2, R4.b). */
export function beesPerFace(
  kind: FrameKind,
  frameNumber: number,
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  return WORKERS_PER_FACE[frameRole(kind, frameNumber, dimensionsInUse)];
}

/** A body on the comb plane, in millimetres, with the direction it faces. */
interface Body {
  readonly x: number;
  readonly y: number;
  readonly alongX: number;
  readonly alongY: number;
}

function bodyAt(x: number, y: number, heading: number): Body {
  return { x, y, alongX: Math.cos(heading), alongY: -Math.sin(heading) };
}

/** How deep two bodies stand inside each other, in millimetres; 0 when apart. */
function overlap(one: Body, other: Body, halfLength: number, width: number): number {
  let depth = 0;
  for (const a of BODY_POINTS) {
    for (const b of BODY_POINTS) {
      const x = one.x - other.x + (one.alongX * a - other.alongX * b) * halfLength;
      const y = one.y - other.y + (one.alongY * a - other.alongY * b) * halfLength;
      const squared = x * x + y * y;
      if (squared < width * width) {
        depth += width - Math.sqrt(squared);
      }
    }
  }
  return depth;
}

/**
 * Places `count` workers on a jittered grid that fills the face evenly without
 * the clumps a purely random scatter gives. The grid follows the shape of the
 * covered area, so a wide comb gets more columns than rows. Every random value
 * comes from the seeded generator, so the same seed always gives the same swarm
 * (ADR 0004).
 */
function placeWorkers(
  count: number,
  comb: Comb,
  size: { width: number; height: number },
  verticalMin: number,
  random: () => number,
  dimensionsInUse: HiveDimensions,
): BeePlacement[] {
  const { workerBee } = dimensionsInUse;
  const halfLength = workerBeeLength(workerBee) / 2;
  // Farther apart than this, no two of the points along the bodies can touch.
  const reach = 2 * Math.max(...BODY_POINTS) * halfLength + workerBee.abdomenWidth;
  const verticalSpan = 1 - verticalMin;
  const aspect = (size.width / size.height) * (2 / verticalSpan);
  const columns = Math.max(1, Math.round(Math.sqrt(count * aspect)));
  const rows = Math.max(1, Math.ceil(count / columns));
  const uStep = 2 / columns;
  const vStep = verticalSpan / rows;

  const bees: BeePlacement[] = [];
  const bodies: Body[] = [];
  for (let index = 0; index < count; index += 1) {
    const row = Math.floor(index / columns);
    const column = index % columns;

    const jitteredU = -1 + (column + 0.5) * uStep + (random() - 0.5) * uStep * JITTER;
    const jitteredV = verticalMin + (row + 0.5) * vStep + (random() - 0.5) * vStep * JITTER;
    const u = Math.min(1 - EDGE_MARGIN, Math.max(-1 + EDGE_MARGIN, jitteredU));
    const v = Math.min(1 - EDGE_MARGIN, Math.max(verticalMin + EDGE_MARGIN, jitteredV));
    const x = (u * size.width) / 2;
    const y = (v * size.height) / 2;

    // Bees are placed row by row, so only the last few rows can touch this one.
    const near = bodies.slice(-NEAR_ROWS * columns).filter((other) => {
      const dx = other.x - x;
      const dy = other.y - y;
      return dx * dx + dy * dy < reach * reach;
    });
    let heading = 0;
    let body = bodyAt(x, y, heading);
    let least = Infinity;
    for (let attempt = 0; attempt < HEADING_TRIES && least > 0; attempt += 1) {
      const candidate = random() * Math.PI * 2;
      const turned = bodyAt(x, y, candidate);
      let depth = 0;
      for (const other of near) {
        depth += overlap(turned, other, halfLength, workerBee.abdomenWidth);
      }
      if (depth < least) {
        least = depth;
        heading = candidate;
        body = turned;
      }
    }

    const rise = Math.max(
      ...BODY_POINTS.map((point) =>
        cappingRise(
          combContentAt(
            comb,
            x + body.alongX * point * halfLength,
            y + body.alongY * point * halfLength,
            dimensionsInUse,
          ),
          dimensionsInUse,
        ),
      ),
    );

    bodies.push(body);
    bees.push({
      type: 'worker',
      u,
      v,
      heading,
      scale: SCALE_MIN + random() * SCALE_VARIATION,
      rise,
    });
  }

  return bees;
}

/**
 * The workers on one face of a frame, from the fixed spring colony and its
 * single seed (ADR 0004, SPEC §5.2). Pure and deterministic: the same face and
 * seed always give the same workers in the same places. Only workers exist in
 * this slice; drones and the queen come later.
 */
export function faceBees(
  kind: FrameKind,
  frameNumber: number,
  face: FrameFace,
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): readonly BeePlacement[] {
  const role = frameRole(kind, frameNumber, dimensionsInUse);
  const generate = kind === 'super' ? superComb : broodComb;
  return placeWorkers(
    beesPerFace(kind, frameNumber, dimensionsInUse),
    generate(frameNumber, face, dimensionsInUse),
    combFaceSize(kind, dimensionsInUse),
    // On a side frame the lower part is still smooth undrawn foundation, so its
    // workers stay on the new comb above the same limit the cells use (R2.b).
    role === 'side' ? combFoundationTop(dimensionsInUse) : -1,
    mulberry32((frameFaceSeed(kind, frameNumber, face, colonySeed) ^ BEE_SEED_SALT) >>> 0),
    dimensionsInUse,
  );
}

/** The workers on both faces of a frame. */
export function frameBees(
  kind: FrameKind,
  frameNumber: number,
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): FrameBees {
  return {
    front: faceBees(kind, frameNumber, 'front', colonySeed, dimensionsInUse),
    back: faceBees(kind, frameNumber, 'back', colonySeed, dimensionsInUse),
  };
}
