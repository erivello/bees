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
  /** Seeded motion; a zero radius means this worker stays at its cell. */
  readonly walk: BeeWalk;
}

export interface BeeWalk {
  /** Radius of a closed route, in millimetres; zero for a stationary bee. */
  readonly radius: number;
  /** Radians per second, signed so neighbours move in different directions. */
  readonly speed: number;
  readonly phase: number;
}

/** Heading tangent to the circular walk, or the original heading when still. */
export function beeHeadingAt(bee: BeePlacement, seconds: number): number {
  return bee.walk.radius === 0 ? bee.heading : bee.heading + seconds * bee.walk.speed;
}

/** A closed, head-first path shared by the CPU and the TSL vertex transform. */
export function beePositionAt(
  bee: BeePlacement,
  seconds: number,
  kind: FrameKind,
  dimensionsInUse: HiveDimensions = dimensions,
): { u: number; v: number } {
  const { width, height } = combFaceSize(kind, dimensionsInUse);
  const angle = bee.walk.phase + seconds * bee.walk.speed;
  return {
    u: bee.u + (2 * bee.walk.radius * (Math.cos(angle) - Math.cos(bee.walk.phase))) / width,
    v: bee.v - (2 * bee.walk.radius * (Math.sin(angle) - Math.sin(bee.walk.phase))) / height,
  };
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
const WALKER_FRACTION = 0.22;
const WALK_RADIUS_CELLS = 2.5;
const WALK_SPEED_MIN = 0.3;
const WALK_SPEED_SPAN = 0.3;
const WALK_SAMPLES = 32;

/**
 * Salt that keeps the worker stream independent from the comb cell stream for
 * the same frame and face, so bee jitter is not correlated with cell contents.
 */
const BEE_SEED_SALT = 0x1f83d9ab;
const WALK_SEED_SALT = 0x5be0cd19;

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
  walkRandom: () => number,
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

    // Reserve the entire path plus a body-length from the comb boundary. A
    // fixed capping clearance sampled over the swept path prevents a walker
    // from disappearing into raised brood and honey caps.
    const available = Math.min(
      size.width / 2 - Math.abs(x),
      size.height / 2 - Math.abs(y),
      y - (verticalMin * size.height) / 2,
    );
    // Same draw from the placement stream as before walking was added.
    const scale = SCALE_MIN + random() * SCALE_VARIATION;
    const bodyReach = (halfLength + workerBee.legSpan / 2) * scale;
    const radius =
      walkRandom() < WALKER_FRACTION
        ? Math.max(
            0,
            Math.min(
              dimensionsInUse.comb.cellSize * WALK_RADIUS_CELLS,
              (available - bodyReach) / 2,
            ),
          )
        : 0;
    const speed =
      radius > 0
        ? (walkRandom() < 0.5 ? -1 : 1) * (WALK_SPEED_MIN + walkRandom() * WALK_SPEED_SPAN)
        : 0;
    const walk: BeeWalk = {
      radius,
      speed,
      phase: radius > 0 ? heading - (Math.sign(speed) * Math.PI) / 2 : walkRandom() * Math.PI * 2,
    };
    let rise = 0;
    for (let sample = 0; sample <= (radius > 0 ? WALK_SAMPLES : 0); sample += 1) {
      const angle = walk.phase + (2 * Math.PI * sample) / WALK_SAMPLES;
      const offsetX = radius * (Math.cos(angle) - Math.cos(walk.phase));
      const offsetY = -radius * (Math.sin(angle) - Math.sin(walk.phase));
      const direction = radius > 0 ? angle + (Math.sign(speed) * Math.PI) / 2 : heading;
      for (const point of BODY_POINTS) {
        rise = Math.max(
          rise,
          cappingRise(
            combContentAt(
              comb,
              x + offsetX + Math.cos(direction) * point * halfLength,
              y + offsetY - Math.sin(direction) * point * halfLength,
              dimensionsInUse,
            ),
            dimensionsInUse,
          ),
        );
      }
    }

    bodies.push(body);
    bees.push({
      type: 'worker',
      u,
      v,
      heading,
      scale,
      rise,
      walk,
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
    mulberry32((frameFaceSeed(kind, frameNumber, face, colonySeed) ^ WALK_SEED_SALT) >>> 0),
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
