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

/** A seeded route in the comb plane, with phase in radians. */
export interface BeeWalk {
  /** Radius of a closed route, in millimetres; zero for a stationary bee. */
  readonly radius: number;
  /** Radians per second, signed so neighbours move in different directions. */
  readonly speed: number;
  /** Initial circle angle for walkers; original body heading for still bees. */
  readonly phase: number;
}

/** Displacement from the placement point in millimetres, in the comb plane. */
export function beeOffsetAt(walk: BeeWalk, seconds: number): { x: number; y: number } {
  const angle = walk.phase + seconds * walk.speed;
  return {
    x: walk.radius * (Math.cos(angle) - Math.cos(walk.phase)),
    y: -walk.radius * (Math.sin(angle) - Math.sin(walk.phase)),
  };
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
  const offset = beeOffsetAt(bee.walk, seconds);
  return {
    u: bee.u + (2 * offset.x) / width,
    v: bee.v + (2 * offset.y) / height,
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
/** Target share; narrow or crowded routes become stationary. */
const WALKER_FRACTION = 0.28;
/** Maximum route radius as a multiple of the cell pitch. */
const WALK_RADIUS_CELLS = 2.5;
/** Signed angular speed is 0.3–0.6 radians per second. */
const WALK_SPEED_MIN = 0.3;
const WALK_SPEED_SPAN = 0.3;
/** Positions checked for capping clearance around a full lap. */
const WALK_SAMPLES = 32;
/** A shorter route would make the bee appear to pivot in place. */
const MIN_WALK_RADIUS_CELLS = 1.15;
/** Circle candidates from longest to shortest, tried in both directions. */
const WALK_RADIUS_FACTORS = [1, 0.8, 0.6] as const;
/** How close two worker centres may come before a route is penalised (mm). */
const NEIGHBOUR_CLEARANCE = 3;
/** Times sampled for overlap over the first seconds of a walk. */
const ROUTE_CHECK_SECONDS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;
/** At most one close encounter across all nearby bees and sampled times. */
const MAX_ROUTE_CONFLICTS = 1;
/** Maximum workers whose routes and capping clearances are resolved per draw. */
const ROUTES_PER_STEP = 500;

/**
 * Separate salts for placement and routes, independent of comb-cell contents;
 * adding motion must not reshuffle where the still bees stand.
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

const STILL_WALK: BeeWalk = { radius: 0, speed: 0, phase: 0 };

/** Fixed placement buckets and sampled positions of routes already settled. */
interface WalkGrid {
  readonly columns: number;
  readonly cellSize: number;
  readonly width: number;
  readonly height: number;
  readonly cells: Map<number, number[]>;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly samples: (Float32Array | null)[];
}

function walkGrid(
  bees: readonly BeePlacement[],
  size: { width: number; height: number },
  cellSize: number,
): WalkGrid {
  const columns = Math.ceil(size.width / cellSize) + 1;
  const cells = new Map<number, number[]>();
  const x = new Float32Array(bees.length);
  const y = new Float32Array(bees.length);
  bees.forEach((bee, index) => {
    x[index] = (bee.u * size.width) / 2;
    y[index] = (bee.v * size.height) / 2;
    const column = Math.floor((x[index]! + size.width / 2) / cellSize);
    const row = Math.floor((y[index]! + size.height / 2) / cellSize);
    const key = row * columns + column;
    const bucket = cells.get(key) ?? [];
    bucket.push(index);
    cells.set(key, bucket);
  });
  return {
    columns,
    cellSize,
    width: size.width,
    height: size.height,
    cells,
    x,
    y,
    samples: Array(bees.length).fill(null),
  };
}

function nearbyWalkers(
  index: number,
  maxRadius: number,
  bees: readonly BeePlacement[],
  grid: WalkGrid,
): number[] {
  const x = grid.x[index] as number;
  const y = grid.y[index] as number;
  const search = 2 * (maxRadius + grid.cellSize / 2) + NEIGHBOUR_CLEARANCE;
  const left = Math.max(0, Math.floor((x - search + grid.width / 2) / grid.cellSize));
  const right = Math.min(
    grid.columns - 1,
    Math.floor((x + search + grid.width / 2) / grid.cellSize),
  );
  const bottom = Math.max(0, Math.floor((y - search + grid.height / 2) / grid.cellSize));
  const top = Math.floor((y + search + grid.height / 2) / grid.cellSize);
  const neighbours: number[] = [];
  for (let row = bottom; row <= top; row += 1) {
    for (let column = left; column <= right; column += 1) {
      for (const other of grid.cells.get(row * grid.columns + column) ?? []) {
        if (other === index) continue;
        const dx = x - (grid.x[other] as number);
        const dy = y - (grid.y[other] as number);
        const reach =
          2 * (maxRadius + (bees[other] as BeePlacement).walk.radius) + NEIGHBOUR_CLEARANCE;
        if (dx * dx + dy * dy < reach * reach) neighbours.push(other);
      }
    }
  }
  return neighbours;
}

/** Clearance of a whole route from nearby workers, sampled at the same times. */
function routeConflicts(
  index: number,
  candidate: BeeWalk,
  neighbours: readonly number[],
  grid: WalkGrid,
  limit: number,
): number {
  let conflicts = 0;
  const x = grid.x[index] as number;
  const y = grid.y[index] as number;
  for (const [sample, seconds] of ROUTE_CHECK_SECONDS.entries()) {
    const offset = beeOffsetAt(candidate, seconds);
    const candidateX = x + offset.x;
    const candidateY = y + offset.y;
    for (const other of neighbours) {
      const positions = grid.samples[other];
      const dx = candidateX - (positions ? positions[sample * 2]! : grid.x[other]!);
      const dy = candidateY - (positions ? positions[sample * 2 + 1]! : grid.y[other]!);
      if (dx * dx + dy * dy < NEIGHBOUR_CLEARANCE * NEIGHBOUR_CLEARANCE) {
        conflicts += 1;
        if (conflicts > limit) return conflicts;
      }
    }
  }
  return conflicts;
}

/** Selects a deterministic route with the least sampled overlap, or rests. */
function chooseWalk(
  index: number,
  bee: BeePlacement,
  all: readonly BeePlacement[],
  grid: WalkGrid,
  size: { width: number; height: number },
  verticalMin: number,
  dimensionsInUse: HiveDimensions,
  random: () => number,
): BeeWalk {
  const x = grid.x[index] as number;
  const y = grid.y[index] as number;
  const halfLength = workerBeeLength(dimensionsInUse.workerBee) / 2;
  const bodyReach = (halfLength + dimensionsInUse.workerBee.legSpan / 2) * bee.scale;
  const available = Math.min(
    size.width / 2 - Math.abs(x),
    size.height / 2 - Math.abs(y),
    y - (verticalMin * size.height) / 2,
  );
  const maxRadius = Math.min(
    dimensionsInUse.comb.cellSize * WALK_RADIUS_CELLS,
    (available - bodyReach) / 2,
  );
  if (maxRadius < dimensionsInUse.comb.cellSize * MIN_WALK_RADIUS_CELLS) return STILL_WALK;

  const baseSpeed = WALK_SPEED_MIN + random() * WALK_SPEED_SPAN;
  const preferredSide = random() < 0.5 ? -1 : 1;
  // Only workers whose starting places could meet on a route need testing.
  const neighbours = nearbyWalkers(index, maxRadius, all, grid);
  let best = STILL_WALK;
  let fewest = Infinity;
  for (const factor of WALK_RADIUS_FACTORS) {
    const radius = maxRadius * factor;
    if (radius < dimensionsInUse.comb.cellSize * MIN_WALK_RADIUS_CELLS) continue;
    for (const sign of [preferredSide, -preferredSide]) {
      const speed = sign * baseSpeed;
      const candidate = {
        radius,
        speed,
        phase: bee.heading - (sign * Math.PI) / 2,
      };
      const conflicts = routeConflicts(
        index,
        candidate,
        neighbours,
        grid,
        Math.min(fewest, MAX_ROUTE_CONFLICTS),
      );
      if (conflicts < fewest) {
        best = candidate;
        fewest = conflicts;
        // Candidates are tried longest first; zero cannot be improved.
        if (conflicts === 0) return candidate;
      }
    }
  }
  return fewest <= MAX_ROUTE_CONFLICTS ? best : STILL_WALK;
}

/**
 * Places `count` workers on a jittered grid that fills the face evenly without
 * the clumps a purely random scatter gives. The grid follows the shape of the
 * covered area, so a wide comb gets more columns than rows. Every random value
 * comes from the seeded generator, so the same seed always gives the same swarm
 * (ADR 0004).
 */
function* placeWorkers(
  count: number,
  comb: Comb,
  size: { width: number; height: number },
  verticalMin: number,
  random: () => number,
  walkRandom: () => number,
  dimensionsInUse: HiveDimensions,
): Generator<'placement' | 'routes', BeePlacement[]> {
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

    const scale = SCALE_MIN + random() * SCALE_VARIATION;
    bodies.push(body);
    bees.push({
      type: 'worker',
      u,
      v,
      heading,
      scale,
      rise: 0,
      walk: STILL_WALK,
    });
  }

  // Select routes only after every original placement is known, so a walk can
  // be compared to stationary neighbours on both earlier and later rows.
  const grid = walkGrid(bees, size, dimensionsInUse.comb.cellSize * WALK_RADIUS_CELLS * 2);
  const intentions = bees.map(() => walkRandom() < WALKER_FRACTION);
  yield 'placement';
  for (let index = 0; index < bees.length; index += 1) {
    const bee = bees[index] as BeePlacement;
    const walk = intentions[index]
      ? chooseWalk(index, bee, bees, grid, size, verticalMin, dimensionsInUse, walkRandom)
      : STILL_WALK;
    if (walk.radius > 0) {
      const positions = new Float32Array(ROUTE_CHECK_SECONDS.length * 2);
      ROUTE_CHECK_SECONDS.forEach((seconds, sample) => {
        const offset = beeOffsetAt(walk, seconds);
        positions[sample * 2] = grid.x[index]! + offset.x;
        positions[sample * 2 + 1] = grid.y[index]! + offset.y;
      });
      grid.samples[index] = positions;
    }
    const x = (bee.u * size.width) / 2;
    const y = (bee.v * size.height) / 2;
    let rise = 0;
    const walking = { ...bee, walk };
    for (let sample = 0; sample <= (walk.radius > 0 ? WALK_SAMPLES : 0); sample += 1) {
      const seconds =
        walk.radius > 0 ? (sample * 2 * Math.PI) / (WALK_SAMPLES * Math.abs(walk.speed)) : 0;
      const offset = beeOffsetAt(walk, seconds);
      const direction = beeHeadingAt(walking, seconds);
      for (const point of BODY_POINTS) {
        rise = Math.max(
          rise,
          cappingRise(
            combContentAt(
              comb,
              x + offset.x + Math.cos(direction) * point * halfLength,
              y + offset.y - Math.sin(direction) * point * halfLength,
              dimensionsInUse,
            ),
            dimensionsInUse,
          ),
        );
      }
    }
    // Keep consuming the old stationary-phase draw so later walkers retain
    // their seeded routes, while the shader uses the actual stationary heading.
    if (walk.radius === 0) walkRandom();
    bees[index] = {
      ...bee,
      rise,
      walk: walk.radius > 0 ? walk : { ...walk, phase: bee.heading },
    };
    if ((index + 1) % ROUTES_PER_STEP === 0 && index + 1 < bees.length) yield 'routes';
  }

  return bees;
}

/** Pure, deterministic preparation; each call performs only one bounded stage. */
export interface FaceBeePreparation {
  readonly stage: 'pending' | 'placement' | 'routes' | 'ready' | 'disposed';
  readonly bees: readonly BeePlacement[] | null;
  step(): boolean;
  dispose(): void;
}

export function prepareFaceBees(
  kind: FrameKind,
  frameNumber: number,
  face: FrameFace,
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): FaceBeePreparation {
  const role = frameRole(kind, frameNumber, dimensionsInUse);
  const generate = kind === 'super' ? superComb : broodComb;
  const size = combFaceSize(kind, dimensionsInUse);
  const count = beesPerFace(kind, frameNumber, dimensionsInUse);
  const verticalMin = role === 'side' ? combFoundationTop(dimensionsInUse) : -1;
  const seed = frameFaceSeed(kind, frameNumber, face, colonySeed);
  function* steps(): Generator<'placement' | 'routes', BeePlacement[]> {
    return yield* placeWorkers(
      count,
      generate(frameNumber, face, dimensionsInUse),
      size,
      verticalMin,
      mulberry32((seed ^ BEE_SEED_SALT) >>> 0),
      mulberry32((seed ^ WALK_SEED_SALT) >>> 0),
      dimensionsInUse,
    );
  }
  const work = steps();
  let stage: FaceBeePreparation['stage'] = 'pending';
  let bees: readonly BeePlacement[] | null = null;
  return {
    get stage() {
      return stage;
    },
    get bees() {
      return bees;
    },
    step(): boolean {
      if (stage === 'ready') return true;
      if (stage === 'disposed') return false;
      const next = work.next();
      stage = next.done ? 'ready' : next.value;
      if (next.done) bees = next.value;
      return next.done === true;
    },
    dispose(): void {
      if (stage === 'disposed') return;
      work.return([]);
      bees = null;
      stage = 'disposed';
    },
  };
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
  const preparation = prepareFaceBees(kind, frameNumber, face, colonySeed, dimensionsInUse);
  while (!preparation.step()) {
    /* Synchronous use for callers that need a completed face. */
  }
  return preparation.bees as readonly BeePlacement[];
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
