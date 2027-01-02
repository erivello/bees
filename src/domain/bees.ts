import {
  broodComb,
  cappingRise,
  combContentAt,
  combContentShare,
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
import { BODY_POINTS, bodyAt, bodySizes, overlap, type Body, type BodySize } from './bee-body';
import { dimensions, type HiveDimensions } from './dimensions';
import { faceQueenCourt, type QueenCourt } from './queen';
import { mulberry32 } from './random';

/**
 * The bees that fill a face, each on a place or a small route of her own. The
 * queen and the court that follows her come from `queen.ts`.
 */
export const SWARM_TYPES = ['worker', 'drone'] as const;
export type SwarmType = (typeof SWARM_TYPES)[number];

/**
 * One bee standing on a comb face, in the face's normalised coordinates:
 * `u` runs across the comb from -1 (left) to 1 (right), `v` from -1 (bottom)
 * to 1 (top) and `heading` turns the body in the comb plane, in radians, from
 * facing right (0) towards facing down (a quarter turn).
 */
export interface BeePlacement {
  readonly type: SwarmType;
  readonly u: number;
  readonly v: number;
  readonly heading: number;
  /** Small size variation, so the bees do not look stamped. */
  readonly scale: number;
  /** How far the cappings under the bee lift it off the cell openings, in millimetres. */
  readonly rise: number;
  /** Seeded motion; a zero radius means this bee stays at its cell. */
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

/** The bees on both faces of a frame, generated together from the seed. */
export interface FrameBees {
  readonly front: readonly BeePlacement[];
  readonly back: readonly BeePlacement[];
}

/**
 * How many bees, drones included, stand on a comb face, by the job of the frame
 * in the colony (SPEC §5.2, PRD #79 R4.b). The central brood frames are crowded
 * with about a thousand bees per face; the stores frames, the side frames being drawn
 * and the super frames carry fewer, as a real colony does.
 */
const BEES_PER_FACE: Record<FrameRole | 'super', number> = {
  brood: 1000,
  stores: 500,
  side: 300,
  super: 250,
};

/**
 * The share of drones among the bees of a face. Most keep to the brood frames
 * and hardly any climb into the super, so the whole colony counts about 4%
 * drones (SPEC §5.2, PRD #79 R5.a).
 */
const DRONE_SHARE: Record<FrameRole | 'super', number> = {
  brood: 0.06,
  stores: 0.025,
  side: 0.01,
  super: 0.002,
};
/** Chance of a drone far from drone brood, against 1 in the middle of it. */
const DRONE_STRAY_WEIGHT = 0.02;
/** How far around a bee, in cells, drone brood attracts a drone. */
const DRONE_BROOD_REACH = 2;

/** Jitter of a bee from its place on the packing grid, as a fraction. */
const JITTER = 0.6;
/** Keeps a worker off the very edge of the comb, in normalised units. */
const EDGE_MARGIN = 0.03;
const SCALE_MIN = 0.94;
const SCALE_VARIATION = 0.1;
/**
 * How many headings a bee tries before settling for the one that overlaps
 * its neighbours least: crowded bees brush past each other, they do not stand
 * inside one another.
 */
const HEADING_TRIES = 8;
/** Spare millimetres when a bee is moved off the ground of the court. */
const COURT_PUSH_MARGIN = 0.1;
/** Share of her half length a bee may start inside that ground before her place is dropped. */
const COURT_EDGE_SHARE = 0.5;
/** How many rows of the packing grid a body can reach across. */
const NEAR_ROWS = 2;
/**
 * Share of each kind that tries to walk; narrow or crowded routes become
 * stationary. Drones gather near the edges, where most routes have no room for
 * their longer body, so more of them have to try for some to walk.
 */
const WALKER_FRACTION: Record<SwarmType, number> = { worker: 0.28, drone: 0.6 };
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
/**
 * How close two worker centres may come before a route is penalised (mm); a
 * wider body asks for proportionally more.
 */
const NEIGHBOUR_CLEARANCE = 3;
/** Times sampled for overlap over the first seconds of a walk. */
const ROUTE_CHECK_SECONDS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;
/** At most one close encounter across all nearby bees and sampled times. */
const MAX_ROUTE_CONFLICTS = 1;
/** Maximum bees whose routes and capping clearances are resolved per draw. */
const ROUTES_PER_STEP = 500;
/** A face with more bees than this chooses its drones in a draw of its own. */
const BEES_PLACED_WITH_DRONES = 500;

/**
 * Separate salts for placement, routes and the choice of the drones: each has
 * its own stream, independent of the one that fills the comb cells.
 */
const BEE_SEED_SALT = 0x1f83d9ab;
const WALK_SEED_SALT = 0x5be0cd19;
const DRONE_SEED_SALT = 0x3c6ef372;

/** The colony role of a frame, with the super as its own role. */
function frameRole(
  kind: FrameKind,
  frameNumber: number,
  dimensionsInUse: HiveDimensions,
): FrameRole | 'super' {
  return kind === 'super' ? 'super' : springFrameRole(frameNumber, dimensionsInUse);
}

/**
 * How many bees stand on one face of a frame, with the drones and, on her face,
 * the queen and her court (SPEC §5.2, R4.b).
 */
export function beesPerFace(
  kind: FrameKind,
  frameNumber: number,
  dimensionsInUse: HiveDimensions = dimensions,
): number {
  return BEES_PER_FACE[frameRole(kind, frameNumber, dimensionsInUse)];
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
  /** Each bee's half of the distance to keep between two centres, by its width. */
  readonly clearance: Float32Array;
  readonly maxClearance: number;
}

function walkGrid(
  bees: readonly BeePlacement[],
  size: { width: number; height: number },
  cellSize: number,
  sizes: Record<SwarmType, BodySize>,
): WalkGrid {
  const clearance = (type: SwarmType): number =>
    (NEIGHBOUR_CLEARANCE * sizes[type].halfWidth) / (2 * sizes.worker.halfWidth);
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
    clearance: Float32Array.from(bees, (bee) => clearance(bee.type)),
    maxClearance: Math.max(...SWARM_TYPES.map(clearance)),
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
  const clearance = grid.clearance[index] as number;
  const search = 2 * (maxRadius + grid.cellSize / 2) + clearance + grid.maxClearance;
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
          2 * (maxRadius + (bees[other] as BeePlacement).walk.radius) +
          clearance +
          (grid.clearance[other] as number);
        if (dx * dx + dy * dy < reach * reach) neighbours.push(other);
      }
    }
  }
  return neighbours;
}

/** Clearance of a whole route from nearby bees, sampled at the same times. */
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
      const clearance = grid.clearance[index]! + grid.clearance[other]!;
      if (dx * dx + dy * dy < clearance * clearance) {
        conflicts += 1;
        if (conflicts > limit) return conflicts;
      }
    }
  }
  return conflicts;
}

/** Whether a route ever reaches the ground of the queen and her court. */
function crossesCourt(
  bee: BeePlacement,
  x: number,
  y: number,
  court: QueenCourt,
  sizes: Record<SwarmType, BodySize>,
): boolean {
  const { ground } = court;
  const size = sizes[bee.type];
  const reach = ground.radius + 2 * bee.walk.radius + size.reach;
  if (Math.hypot(x - ground.x, y - ground.y) > reach) return false;
  for (let sample = 0; sample < WALK_SAMPLES; sample += 1) {
    const seconds = (sample * 2 * Math.PI) / (WALK_SAMPLES * Math.abs(bee.walk.speed));
    const offset = beeOffsetAt(bee.walk, seconds);
    const body = bodyAt(size, x + offset.x, y + offset.y, beeHeadingAt(bee, seconds));
    if (court.intrusion(body) > 0) return true;
  }
  return false;
}

/** Moves a body straight outwards until it is clear of the court's ground. */
function clearOfCourt(body: Body, { ground, intrusion }: QueenCourt): Body {
  let clear = body;
  for (let depth = intrusion(clear); depth > 0; depth = intrusion(clear)) {
    const [dx, dy] = [clear.x - ground.x, clear.y - ground.y];
    const push = (depth + COURT_PUSH_MARGIN) / Math.hypot(dx, dy);
    clear = { ...clear, x: clear.x + dx * push, y: clear.y + dy * push };
  }
  return clear;
}

/** Selects a deterministic route with the least sampled overlap, or rests. */
function chooseWalk(
  index: number,
  bee: BeePlacement,
  all: readonly BeePlacement[],
  grid: WalkGrid,
  size: { width: number; height: number },
  verticalMin: number,
  sizes: Record<SwarmType, BodySize>,
  dimensionsInUse: HiveDimensions,
  court: QueenCourt | null,
  random: () => number,
): BeeWalk {
  const x = grid.x[index] as number;
  const y = grid.y[index] as number;
  const bodyReach = sizes[bee.type].reach * bee.scale;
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
  // Only bees whose starting places could meet on a route need testing.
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
      if (court !== null && crossesCourt({ ...bee, walk: candidate }, x, y, court, sizes)) continue;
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
 * Which places on the packing grid go to a drone: a seeded draw without
 * repeats, weighted so that drones gather on and around drone brood (R5.a).
 * No two drones get places side by side, where their longer bodies would stand
 * inside each other. `places` are the middles of the grid cells, row by row, in
 * millimetres on the face; the taken ones belong to the queen and her court.
 */
function dronePlaces(
  places: readonly { x: number; y: number }[],
  columns: number,
  count: number,
  isTaken: (index: number) => boolean,
  comb: Comb,
  random: () => number,
  dimensionsInUse: HiveDimensions,
): Set<number> {
  // Rounding with a draw lets a share below one bee per face leave most empty.
  const wanted = Math.floor(count + random());
  const ranked = places.map(({ x, y }, index) => {
    const near = combContentShare(comb, 'droneBrood', x, y, DRONE_BROOD_REACH, dimensionsInUse);
    const weight = DRONE_STRAY_WEIGHT + (1 - DRONE_STRAY_WEIGHT) * near;
    return { index, rank: random() ** (1 / weight) };
  });
  ranked.sort((one, other) => other.rank - one.rank);
  const chosen = new Set<number>();
  for (const { index } of ranked) {
    if (chosen.size >= wanted) break;
    if (isTaken(index)) continue;
    const column = index % columns;
    const beside =
      (column > 0 && chosen.has(index - 1)) ||
      (column < columns - 1 && chosen.has(index + 1)) ||
      chosen.has(index - columns) ||
      chosen.has(index + columns);
    if (!beside) chosen.add(index);
  }
  return chosen;
}

/** The packing grid of a face: the middle of every place, in millimetres, row by row. */
function packingGrid(count: number, size: { width: number; height: number }, verticalMin: number) {
  const verticalSpan = 1 - verticalMin;
  const aspect = (size.width / size.height) * (2 / verticalSpan);
  const columns = Math.max(1, Math.round(Math.sqrt(count * aspect)));
  const rows = Math.max(1, Math.ceil(count / columns));
  const uStep = 2 / columns;
  const vStep = verticalSpan / rows;
  const places = Array.from({ length: count }, (_, index) => ({
    x: ((-1 + ((index % columns) + 0.5) * uStep) * size.width) / 2,
    y: ((verticalMin + (Math.floor(index / columns) + 0.5) * vStep) * size.height) / 2,
  }));
  return { columns, rows, uStep, vStep, places };
}

/**
 * The packing grid of the queen's face: a little denser, so that leaving out the
 * places on the ground of her court still gives `count` bees. Every row is full:
 * a last row with a few bees would leave the top of the comb bare.
 */
function packingGridAround(
  count: number,
  court: QueenCourt,
  size: { width: number; height: number },
  verticalMin: number,
  worker: BodySize,
) {
  const point: BodySize = {
    ...worker,
    halfLength: 0,
    halfWidth: COURT_EDGE_SHARE * worker.halfLength,
  };
  for (let total = count; ;) {
    const grid = packingGrid(total, size, verticalMin);
    if (total < grid.columns * grid.rows) {
      total = grid.columns * grid.rows;
      continue;
    }
    const free = grid.places.flatMap((place, index) =>
      court.intrusion(bodyAt(point, place.x, place.y, 0)) > 0 ? [] : [index],
    );
    if (free.length < count) {
      // Every missing bee needs at least one place more.
      total += count - free.length;
      continue;
    }
    // Full rows give more places than needed: leave out a few, evenly spaced.
    const upTo = (place: number): number => Math.floor((place * count) / free.length);
    const kept = new Set(free.filter((_, place) => upTo(place + 1) > upTo(place)));
    return { ...grid, isTaken: (index: number): boolean => !kept.has(index) };
  }
}

/**
 * Places `count` bees on a jittered grid that fills the face evenly without
 * the clumps a purely random scatter gives. The grid follows the shape of the
 * covered area, so a wide comb gets more columns than rows. Every random value
 * comes from the seeded generator, so the same seed always gives the same swarm
 * (ADR 0004). On the queen's face the count includes her and her court, and the
 * bees placed here never step on the ground those two cover.
 */
function* placeBees(
  count: number,
  droneShare: number,
  comb: Comb,
  size: { width: number; height: number },
  verticalMin: number,
  random: () => number,
  walkRandom: () => number,
  droneRandom: () => number,
  court: QueenCourt | null,
  dimensionsInUse: HiveDimensions,
): Generator<'drones' | 'placement' | 'routes', BeePlacement[]> {
  const sizes = bodySizes(dimensionsInUse);
  const { columns, uStep, vStep, places, isTaken } =
    court === null
      ? { ...packingGrid(count, size, verticalMin), isTaken: () => false }
      : packingGridAround(count - 1 - court.members.length, court, size, verticalMin, sizes.worker);
  const wantedDrones = count * droneShare;
  const drones = dronePlaces(
    places,
    columns,
    wantedDrones,
    isTaken,
    comb,
    droneRandom,
    dimensionsInUse,
  );
  if (count > BEES_PLACED_WITH_DRONES) yield 'drones';

  const bees: BeePlacement[] = [];
  const bodies: Body[] = [];
  for (let index = 0; index < places.length; index += 1) {
    if (isTaken(index)) continue;
    const row = Math.floor(index / columns);
    const column = index % columns;

    const jitteredU = -1 + (column + 0.5) * uStep + (random() - 0.5) * uStep * JITTER;
    const jitteredV = verticalMin + (row + 0.5) * vStep + (random() - 0.5) * vStep * JITTER;
    const type: SwarmType = drones.has(index) ? 'drone' : 'worker';
    const bodySize = sizes[type];
    // A drone is long enough to hang over the edge: keep all of it on the comb.
    const room = type === 'drone' ? 2 * bodySize.halfLength * (SCALE_MIN + SCALE_VARIATION) : 0;
    const uMargin = Math.max(EDGE_MARGIN, room / size.width);
    const vMargin = Math.max(EDGE_MARGIN, room / size.height);
    const u = Math.min(1 - uMargin, Math.max(-1 + uMargin, jitteredU));
    const v = Math.min(1 - vMargin, Math.max(verticalMin + vMargin, jitteredV));
    const x = (u * size.width) / 2;
    const y = (v * size.height) / 2;

    // Bees are placed row by row, so only the last few rows can touch this one.
    const near = bodies.slice(-NEAR_ROWS * columns).filter((other) => {
      const dx = other.x - x;
      const dy = other.y - y;
      // Beside the court both may have been moved outwards, hence the longer look.
      const moved = court === null ? 0 : 2 * bodySize.halfLength;
      const reach = bodySize.touch + other.size.touch + moved;
      return dx * dx + dy * dy < reach * reach;
    });
    let heading = 0;
    let body = bodyAt(bodySize, x, y, heading);
    let least = Infinity;
    for (let attempt = 0; attempt < HEADING_TRIES && least > 0; attempt += 1) {
      const candidate = random() * Math.PI * 2;
      const standing = bodyAt(bodySize, x, y, candidate);
      const turned = court === null ? standing : clearOfCourt(standing, court);
      let depth = 0;
      for (const other of near) {
        depth += overlap(turned, other);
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
      type,
      u: body.x === x ? u : (2 * body.x) / size.width,
      v: body.y === y ? v : (2 * body.y) / size.height,
      heading,
      scale,
      rise: 0,
      walk: STILL_WALK,
    });
  }

  // Select routes only after every original placement is known, so a walk can
  // be compared to stationary neighbours on both earlier and later rows.
  const grid = walkGrid(bees, size, dimensionsInUse.comb.cellSize * WALK_RADIUS_CELLS * 2, sizes);
  const intentions = bees.map((bee) => walkRandom() < WALKER_FRACTION[bee.type]);
  yield 'placement';
  for (let index = 0; index < bees.length; index += 1) {
    const bee = bees[index] as BeePlacement;
    const { halfLength } = sizes[bee.type];
    const walk = intentions[index]
      ? chooseWalk(
          index,
          bee,
          bees,
          grid,
          size,
          verticalMin,
          sizes,
          dimensionsInUse,
          court,
          walkRandom,
        )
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
  readonly stage: 'pending' | 'court' | 'drones' | 'placement' | 'routes' | 'ready' | 'disposed';
  readonly bees: readonly BeePlacement[] | null;
  /** The queen and her court, on the only face that has them; null elsewhere. */
  readonly court: QueenCourt | null;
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
  let court: QueenCourt | null = null;
  function* steps(): Generator<'court' | 'drones' | 'placement' | 'routes', BeePlacement[]> {
    court = faceQueenCourt(kind, frameNumber, face, colonySeed, dimensionsInUse);
    if (court !== null) yield 'court';
    return yield* placeBees(
      count,
      DRONE_SHARE[role],
      generate(frameNumber, face, dimensionsInUse),
      size,
      verticalMin,
      mulberry32((seed ^ BEE_SEED_SALT) >>> 0),
      mulberry32((seed ^ WALK_SEED_SALT) >>> 0),
      mulberry32((seed ^ DRONE_SEED_SALT) >>> 0),
      court,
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
    get court() {
      return court;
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
      court = null;
      stage = 'disposed';
    },
  };
}

/**
 * The bees on one face of a frame, from the fixed spring colony and its single
 * seed (ADR 0004, SPEC §5.2). Pure and deterministic: the same face and seed
 * always give the same workers and drones in the same places. On the queen's face
 * she and her court are not in the list: `faceQueenCourt` gives them, and the two
 * together make `beesPerFace`.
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

/** The bees on both faces of a frame. */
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
