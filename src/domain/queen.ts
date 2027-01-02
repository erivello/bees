import { BODY_POINTS, bodySizes, type Body, type BodySize } from './bee-body';
import {
  broodComb,
  cappingRise,
  combCellCentre,
  combCellIndex,
  combContentAt,
  combFaceSize,
  SPRING_COLONY_SEED,
  springColony,
  type CellContent,
  type Comb,
  type FrameFace,
  type FrameKind,
} from './comb';
import { dimensions, type HiveDimensions } from './dimensions';
import { mulberry32 } from './random';

/** The year the colony's queen was born, which decides the colour of her mark (SPEC §5.1). */
export const QUEEN_BIRTH_YEAR = 2025;

/** The colours beekeepers mark queens with, all over the world. */
export type QueenMarkColour = 'white' | 'yellow' | 'red' | 'green' | 'blue';

/** One colour for each pair of last digits, from the years ending in 1 and 6. */
const MARK_COLOURS: readonly QueenMarkColour[] = ['white', 'yellow', 'red', 'green', 'blue'];

/**
 * The international colour for a year of birth: white for years ending in 1 or
 * 6, yellow for 2 or 7, red for 3 or 8, green for 4 or 9 and blue for 5 or 0.
 */
export function queenMarkColour(birthYear: number): QueenMarkColour {
  if (!Number.isInteger(birthYear) || birthYear < 1) {
    throw new Error(`${birthYear} is not a year of birth.`);
  }
  return MARK_COLOURS[(birthYear + 4) % 5] as QueenMarkColour;
}

/** The one comb face of the whole colony the queen lives on. */
export interface QueenHome {
  readonly frameNumber: number;
  readonly face: FrameFace;
}

/** Where a bee of the court, or the queen, stands at one moment, in millimetres. */
export interface CourtPose {
  /** From the centre of the face: `x` to the right, `y` up. */
  readonly x: number;
  readonly y: number;
  /** Same convention as `BeePlacement.heading`. */
  readonly heading: number;
  /** How far the cappings under the bee lift it off the cell openings. */
  readonly rise: number;
  /** Distance walked so far, which drives the legs. */
  readonly stride: number;
  /** How fast she is walking, in millimetres per second. */
  readonly speed: number;
}

/** A cell the queen pauses on. */
export interface QueenStop {
  readonly x: number;
  readonly y: number;
  readonly content: CellContent;
}

/** One worker of the court. */
export interface CourtMember {
  /** Her place around the queen, as a fixed direction on the comb, in radians. */
  readonly angle: number;
  /** How late she follows when the queen walks away from her, in seconds. */
  readonly lag: number;
  readonly swayPhase: number;
  readonly swaySpeed: number;
  readonly scale: number;
}

/** One leg of the walk: a pause on a cell, then the way to the next one. */
interface Leg {
  readonly startTime: number;
  readonly pause: number;
  readonly duration: number;
  readonly startDistance: number;
  readonly length: number;
}

/**
 * The queen with her court on one comb face: a closed walk from cell to cell,
 * and the workers that follow her. Everything is a function of time, so the
 * renderer and the tests read the same movement (ADR 0004).
 */
export interface QueenCourt extends QueenHome {
  /** The cells she pauses on, in order; the first holds an egg. */
  readonly stops: readonly QueenStop[];
  /** Seconds to walk the whole loop once. */
  readonly period: number;
  readonly members: readonly CourtMember[];
  queenAt(seconds: number): CourtPose;
  memberAt(member: CourtMember, seconds: number): CourtPose;
  /**
   * How far outwards a body must move to stay out of the ground the queen and
   * her court ever cover, in millimetres; 0 when it is clear of it.
   */
  intrusion(body: Body): number;
  /** Centre of that ground, and the distance past which nothing can intrude. */
  readonly ground: { readonly x: number; readonly y: number; readonly radius: number };
}

/** Separate salts, so the queen's draws never move another bee (ADR 0004). */
const HOME_SEED_SALT = 0xa54ff53a;
const WALK_SEED_SALT = 0x510e527f;

const BROOD_CONTENTS: ReadonlySet<CellContent> = new Set([
  'egg',
  'youngLarva',
  'matureLarva',
  'cappedBrood',
]);

// The loop she walks: an oval a few cells wide, longer along the ring of eggs.
const STOP_COUNT = 7;
/** Half the length and half the width of the oval, in cells. */
const LOOP_HALF_LENGTH_CELLS = 2.8;
const LOOP_HALF_WIDTH_CELLS = 2.3;
/** How far a pause may fall from its place on the oval, in cells. */
const STOP_JITTER_CELLS = 0.3;
/** Tightest bend she takes, as a radius in millimetres: her court has to swing round with her. */
const MIN_BEND_RADIUS = 7.5;
/** Points measured along each leg to walk it at an even pace. */
const LEG_SAMPLES = 24;
/** Points looked at along each leg for its bends. */
const BEND_SAMPLES = 8;
/**
 * Points checked along each leg for the cells under her, about a tenth of a
 * millimetre apart, and how far to either side: together they leave no corner of
 * another cell that the path could clip between two points.
 */
const FOOTING_SAMPLES = 128;
const FOOTING_MARGIN = 0.15;
/** Average millimetres per second between two cells; the peak is half as much again. */
const QUEEN_SPEED = 1.8;
const PAUSE_MIN_SECONDS = 2;
const PAUSE_SPAN_SECONDS = 3;

const COURT_MIN = 8;
const COURT_SPAN = 3;
/** Room between the queen and the heads of her court, in millimetres. */
const COURT_GAP = 1.9;
const COURT_SWAY = 0.45;
/** How fast each worker shifts towards the queen and back, in radians per second. */
const SWAY_SPEED_MIN = 0.5;
const SWAY_SPEED_SPAN = 0.5;
/** Small size differences, so the court does not look stamped. */
const COURT_SCALE_MIN = 0.95;
const COURT_SCALE_VARIATION = 0.07;
/** How far from an even spread a worker may stand, as a fraction of a place. */
const COURT_ANGLE_JITTER = 0.1;
const COURT_LAG_MIN = 0.3;
const COURT_LAG_SPAN = 0.8;
/** How far towards her head or tail the workers beside them look, as a fraction. */
const COURT_LOOK_ALONG = 0.45;

/** Directions in which the outline of the court's ground is measured. */
const OUTLINE_BINS = 72;
const OUTLINE_STEP_SECONDS = 0.6;
/** Spare room around that ground, in millimetres: legs, sway and sampling. */
const OUTLINE_MARGIN = 1.1;

/** Smoothed map of the cappings: pitch, reach of the highest one and blur, in mm and steps. */
const RISE_PITCH = 1.5;
const RISE_SPREAD_STEPS = 3;
const RISE_BLUR_STEPS = 1;

/** The frame and face of the queen: always the same for a seed, never in the super (R8). */
export function queenHome(
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): QueenHome {
  const random = mulberry32((colonySeed ^ HOME_SEED_SALT) >>> 0);
  const broodFrames = springColony(dimensionsInUse).roles.flatMap((role, index) =>
    role === 'brood' ? [index + 1] : [],
  );
  const frameNumber = broodFrames[Math.floor(random() * broodFrames.length)];
  if (frameNumber === undefined) {
    throw new Error('The colony has no brood frame for its queen.');
  }
  return { frameNumber, face: random() < 0.5 ? 'front' : 'back' };
}

/** The last court built, by its colony: there is one queen, and building her takes time. */
let lastCourt: {
  readonly seed: number;
  readonly dimensions: HiveDimensions;
  readonly court: QueenCourt;
} | null = null;

/** The queen of a colony with her court; the same colony gives the same object. */
export function colonyQueenCourt(
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): QueenCourt {
  if (lastCourt?.seed !== colonySeed || lastCourt.dimensions !== dimensionsInUse) {
    const home = queenHome(colonySeed, dimensionsInUse);
    lastCourt = {
      seed: colonySeed,
      dimensions: dimensionsInUse,
      court: createQueenCourt(home, colonySeed, dimensionsInUse),
    };
  }
  return lastCourt.court;
}

/** The queen and her court if they live on this face, or null on every other one. */
export function faceQueenCourt(
  kind: FrameKind,
  frameNumber: number,
  face: FrameFace,
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): QueenCourt | null {
  if (kind === 'super') return null;
  const home = queenHome(colonySeed, dimensionsInUse);
  if (home.frameNumber !== frameNumber || home.face !== face) return null;
  return colonyQueenCourt(colonySeed, dimensionsInUse);
}

/** Builds the walk and the court of a queen living on a given brood face. */
export function createQueenCourt(
  home: QueenHome,
  colonySeed: number = SPRING_COLONY_SEED,
  dimensionsInUse: HiveDimensions = dimensions,
): QueenCourt {
  const random = mulberry32((colonySeed ^ WALK_SEED_SALT) >>> 0);
  const comb = broodComb(home.frameNumber, home.face, dimensionsInUse);
  const { queen, worker } = bodySizes(dimensionsInUse);

  const path = chooseLoop(comb, random, dimensionsInUse, queen.halfLength + 2 * worker.reach);
  const legs = timeLegs(path, random);
  const lastLeg = legs[legs.length - 1] as Leg;
  const period = lastLeg.startTime + lastLeg.pause + lastLeg.duration;
  const loopLength = lastLeg.startDistance + lastLeg.length;

  const count = COURT_MIN + Math.floor(random() * COURT_SPAN);
  const turn = random() * Math.PI * 2;
  const members: CourtMember[] = Array.from({ length: count }, (_, index) => ({
    angle: turn + ((index + (random() - 0.5) * 2 * COURT_ANGLE_JITTER) * Math.PI * 2) / count,
    lag: COURT_LAG_MIN + random() * COURT_LAG_SPAN,
    swayPhase: random() * Math.PI * 2,
    swaySpeed: SWAY_SPEED_MIN + random() * SWAY_SPEED_SPAN,
    scale: COURT_SCALE_MIN + random() * COURT_SCALE_VARIATION,
  }));

  /** Where she is, which way she walks and how far she has come, without the rise. */
  const walkAt = (seconds: number) => {
    const lap = Math.floor(seconds / period);
    const time = seconds - lap * period;
    let index = legs.length - 1;
    while (index > 0 && time < (legs[index] as Leg).startTime) index -= 1;
    const leg = legs[index] as Leg;
    const share = Math.min(1, Math.max(0, (time - leg.startTime - leg.pause) / leg.duration));
    // She sets off and stops gently, so nothing jerks at a cell.
    const eased = share * share * (3 - 2 * share);
    return {
      ...pointOnLoop(path, index, eased),
      stride: lap * loopLength + leg.startDistance + eased * leg.length,
      speed: (leg.length * 6 * share * (1 - share)) / leg.duration,
    };
  };

  /**
   * The ring is an oval around her long body that turns with her, while each
   * worker keeps her own direction on the comb: as the queen turns, a worker at
   * her side comes to stand at her head, stepping back to make room. Those she
   * walks towards give way at once and those she leaves follow late.
   */
  const standAt = (member: CourtMember, seconds: number) => {
    const now = walkAt(seconds);
    const ahead = Math.cos(member.angle - Math.atan2(now.alongY, now.alongX));
    const centre = walkAt(seconds - (member.lag * (1 - ahead)) / 2);
    const around = member.angle - Math.atan2(centre.alongY, centre.alongX);
    const sway = COURT_SWAY * Math.sin(member.swayPhase + seconds * member.swaySpeed);
    const room = worker.halfLength * member.scale + COURT_GAP + sway;
    const along = (queen.halfLength + room) * Math.cos(around);
    const across = (queen.halfWidth + room) * Math.sin(around);
    const x = centre.x + along * centre.alongX - across * centre.alongY;
    const y = centre.y + along * centre.alongY + across * centre.alongX;
    // She looks at the nearest part of the queen rather than at her middle.
    const look = ((x - now.x) * now.alongX + (y - now.y) * now.alongY) * COURT_LOOK_ALONG;
    const lookX = now.x + look * now.alongX - x;
    const lookY = now.y + look * now.alongY - y;
    return { x, y, heading: Math.atan2(-lookY, lookX), stride: centre.stride + sway };
  };

  const outline = courtOutline(period, members, standAt, path, worker);
  const riseAt = risesAround(comb, outline, dimensionsInUse);
  const bodyRise = (size: BodySize, x: number, y: number, heading: number): number =>
    Math.max(
      ...BODY_POINTS.map((point) =>
        riseAt(
          x + Math.cos(heading) * point * size.halfLength,
          y - Math.sin(heading) * point * size.halfLength,
        ),
      ),
    );

  return {
    ...home,
    stops: path.stops,
    period,
    members,
    ground: outline.ground,
    intrusion: outline.intrusion,
    queenAt(seconds) {
      const { x, y, alongX, alongY, stride, speed } = walkAt(seconds);
      const heading = Math.atan2(-alongY, alongX);
      return { x, y, heading, stride, speed, rise: bodyRise(queen, x, y, heading) };
    },
    memberAt(member, seconds) {
      const stand = standAt(member, seconds);
      const step = 0.05;
      const next = standAt(member, seconds + step);
      return {
        ...stand,
        speed: Math.hypot(next.x - stand.x, next.y - stand.y) / step,
        rise: bodyRise(worker, stand.x, stand.y, stand.heading),
      };
    },
  };
}

/** A closed smooth curve through the cells she pauses on. */
interface Loop {
  readonly stops: readonly QueenStop[];
  /** For each leg, the distance walked at evenly spaced points of its curve. */
  readonly distances: readonly Float64Array[];
}

/** A point of a closed Catmull-Rom curve and its direction, `share` of the way along a leg. */
function curveAt(stops: readonly QueenStop[], index: number, share: number) {
  const count = stops.length;
  const at = (offset: number) => stops[(index + offset + count) % count] as QueenStop;
  const [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
  const axis = (key: 'x' | 'y') => {
    const one = (c[key] - a[key]) / 2;
    const two = a[key] - 2.5 * b[key] + 2 * c[key] - d[key] / 2;
    const three = (d[key] - a[key]) / 2 + 1.5 * (b[key] - c[key]);
    return {
      at: b[key] + share * (one + share * (two + share * three)),
      slope: one + share * (2 * two + share * 3 * three),
    };
  };
  const x = axis('x');
  const y = axis('y');
  const length = Math.hypot(x.slope, y.slope);
  return { x: x.at, y: y.at, alongX: x.slope / length, alongY: y.slope / length };
}

/** The point a given share of the distance along a leg. */
function pointOnLoop(loop: Loop, leg: number, share: number) {
  const distances = loop.distances[leg] as Float64Array;
  const wanted = share * (distances[LEG_SAMPLES] as number);
  let sample = 1;
  while (sample < LEG_SAMPLES && (distances[sample] as number) < wanted) sample += 1;
  const before = distances[sample - 1] as number;
  const step = (distances[sample] as number) - before;
  return curveAt(loop.stops, leg, (sample - 1 + (wanted - before) / step) / LEG_SAMPLES);
}

function measureLoop(stops: readonly QueenStop[]): Loop {
  const distances = stops.map((_, leg) => {
    const walked = new Float64Array(LEG_SAMPLES + 1);
    let last = curveAt(stops, leg, 0);
    for (let sample = 1; sample <= LEG_SAMPLES; sample += 1) {
      const point = curveAt(stops, leg, sample / LEG_SAMPLES);
      walked[sample] =
        (walked[sample - 1] as number) + Math.hypot(point.x - last.x, point.y - last.y);
      last = point;
    }
    return walked;
  });
  return { stops, distances };
}

/** The smallest radius of the curve through the stops, in millimetres. */
function tightestBend(stops: readonly QueenStop[]): number {
  let tightest = Infinity;
  let before = curveAt(stops, 0, 0);
  for (let sample = 1; sample <= stops.length * BEND_SAMPLES; sample += 1) {
    const leg = Math.floor(sample / BEND_SAMPLES) % stops.length;
    const after = curveAt(stops, leg, (sample % BEND_SAMPLES) / BEND_SAMPLES);
    const turn = Math.acos(
      Math.min(1, before.alongX * after.alongX + before.alongY * after.alongY),
    );
    const step = Math.hypot(after.x - before.x, after.y - before.y);
    tightest = Math.min(tightest, step / Math.max(turn, 1e-6));
    before = after;
  }
  return tightest;
}

/** Pauses and walking times; the legs follow each other without a gap. */
function timeLegs(loop: Loop, random: () => number): Leg[] {
  let startTime = 0;
  let startDistance = 0;
  return loop.distances.map((distances) => {
    const length = distances[LEG_SAMPLES] as number;
    const pause = PAUSE_MIN_SECONDS + random() * PAUSE_SPAN_SECONDS;
    const duration = length / QUEEN_SPEED;
    const leg = { startTime, pause, duration, startDistance, length };
    startTime += pause + duration;
    startDistance += length;
    return leg;
  });
}

/**
 * A loop that starts on an egg and never leaves the brood: an oval laid along
 * the ring of eggs, with every pause moved to the middle of a cell. Egg cells
 * are tried in a seeded order until the whole loop fits without a sharp bend.
 */
function chooseLoop(
  comb: Comb,
  random: () => number,
  dimensionsInUse: HiveDimensions,
  room: number,
): Loop {
  const { cellSize } = dimensionsInUse.comb;
  const face = combFaceSize('brood', dimensionsInUse);
  const eggs = comb.cells.flatMap((content, index) => (content === 'egg' ? [index] : []));
  const halfLength = LOOP_HALF_LENGTH_CELLS * cellSize;
  const halfWidth = LOOP_HALF_WIDTH_CELLS * cellSize;
  const way = random() < 0.5 ? -1 : 1;

  let gentlest: readonly QueenStop[] | null = null;
  let widestBend = 0;
  while (eggs.length > 0) {
    const [cell = 0] = eggs.splice(Math.floor(random() * eggs.length), 1);
    const start = combCellCentre(comb, cell, dimensionsInUse);
    // The nest surrounds the middle of the comb, so the brood lies inwards.
    const distance = Math.hypot(start.x, start.y);
    const inX = -start.x / distance;
    const inY = -start.y / distance;
    const stops: QueenStop[] = [];
    for (let stop = 0; stop < STOP_COUNT; stop += 1) {
      const angle = (way * stop * 2 * Math.PI) / STOP_COUNT;
      const jitter = stop === 0 ? 0 : STOP_JITTER_CELLS * cellSize;
      const inwards = halfWidth * (1 - Math.cos(angle)) + (random() - 0.5) * 2 * jitter;
      const aside = halfLength * Math.sin(angle) + (random() - 0.5) * 2 * jitter;
      const point = {
        x: start.x + inX * inwards - inY * aside,
        y: start.y + inY * inwards + inX * aside,
      };
      const index = combCellIndex(comb, point, dimensionsInUse);
      stops.push({
        ...combCellCentre(comb, index, dimensionsInUse),
        content: comb.cells[index] as CellContent,
      });
    }
    if (!stops.every(({ content }) => BROOD_CONTENTS.has(content))) continue;
    // The bends are quick to measure, so they rule out a loop before its cells do.
    const bend = tightestBend(stops);
    if (bend <= widestBend || !staysOnBrood(stops, comb, face, room, dimensionsInUse)) continue;
    if (bend >= MIN_BEND_RADIUS) return measureLoop(stops);
    widestBend = bend;
    gentlest = stops;
  }
  if (gentlest !== null) return measureLoop(gentlest);
  throw new Error('No egg on this face leaves room for the queen and her court.');
}

/** Whether the whole curve runs over brood and leaves the court room on the comb. */
function staysOnBrood(
  stops: readonly QueenStop[],
  comb: Comb,
  face: { readonly width: number; readonly height: number },
  room: number,
  dimensionsInUse: HiveDimensions,
): boolean {
  const isBrood = (x: number, y: number): boolean =>
    BROOD_CONTENTS.has(combContentAt(comb, x, y, dimensionsInUse));
  for (let sample = 0; sample < stops.length * FOOTING_SAMPLES; sample += 1) {
    const leg = Math.floor(sample / FOOTING_SAMPLES);
    const point = curveAt(stops, leg, (sample % FOOTING_SAMPLES) / FOOTING_SAMPLES);
    const { x, y } = point;
    if (Math.abs(x) + room >= face.width / 2 || Math.abs(y) + room >= face.height / 2) return false;
    const asideX = -point.alongY * FOOTING_MARGIN;
    const asideY = point.alongX * FOOTING_MARGIN;
    if (!isBrood(x + asideX, y + asideY) || !isBrood(x - asideX, y - asideY)) return false;
  }
  return true;
}

type Stand = (
  member: CourtMember,
  seconds: number,
) => { readonly x: number; readonly y: number; readonly heading: number };

/**
 * The ground the queen and her court cover over a whole loop, as its farthest
 * reach in every direction from the middle of the loop. The other bees stay out
 * of it, so none ever stands on them or walks through them.
 */
function courtOutline(
  period: number,
  members: readonly CourtMember[],
  standAt: Stand,
  loop: Loop,
  worker: BodySize,
) {
  const middle = (key: 'x' | 'y') =>
    loop.stops.reduce((total, stop) => total + stop[key], 0) / loop.stops.length;
  const x = middle('x');
  const y = middle('y');
  const reach = new Float64Array(OUTLINE_BINS);
  const binOf = (angle: number): number =>
    ((Math.round((angle * OUTLINE_BINS) / (2 * Math.PI)) % OUTLINE_BINS) + OUTLINE_BINS) %
    OUTLINE_BINS;

  for (let seconds = 0; seconds < period; seconds += OUTLINE_STEP_SECONDS) {
    for (const member of members) {
      const stand = standAt(member, seconds);
      // She faces inwards, so the end of her abdomen reaches farthest.
      const tailX = stand.x - Math.cos(stand.heading) * worker.halfLength - x;
      const tailY = stand.y + Math.sin(stand.heading) * worker.halfLength - y;
      const far = Math.hypot(tailX, tailY) + OUTLINE_MARGIN;
      const angle = Math.atan2(tailY, tailX);
      const spread = Math.ceil(
        (Math.asin(Math.min(1, (worker.halfWidth + OUTLINE_MARGIN) / far)) * OUTLINE_BINS) /
          (2 * Math.PI),
      );
      for (let bin = -spread; bin <= spread; bin += 1) {
        const at = binOf(angle + (bin * 2 * Math.PI) / OUTLINE_BINS);
        reach[at] = Math.max(reach[at] as number, far);
      }
    }
  }

  const farthest = Math.max(...reach);
  return {
    ground: { x, y, radius: farthest },
    intrusion(body: Body): number {
      const { halfLength, halfWidth } = body.size;
      if (Math.hypot(body.x - x, body.y - y) > farthest + halfLength + halfWidth) return 0;
      let deepest = 0;
      for (const point of [-1, ...BODY_POINTS, 1]) {
        const dx = body.x + body.alongX * point * body.size.halfLength - x;
        const dy = body.y + body.alongY * point * body.size.halfLength - y;
        const inside =
          (reach[binOf(Math.atan2(dy, dx))] as number) + body.size.halfWidth - Math.hypot(dx, dy);
        deepest = Math.max(deepest, inside);
      }
      return deepest;
    },
  };
}

/**
 * The height of the cappings around the court as a smooth surface, never below
 * a capping: bees that cross from open to capped cells climb instead of jumping.
 */
function risesAround(
  comb: Comb,
  { ground }: { readonly ground: QueenCourt['ground'] },
  dimensionsInUse: HiveDimensions,
): (x: number, y: number) => number {
  const half = Math.ceil(ground.radius / RISE_PITCH) + 1;
  const side = 2 * half + 1;
  let field = new Float64Array(side * side);
  for (let row = 0; row < side; row += 1) {
    for (let column = 0; column < side; column += 1) {
      const content = combContentAt(
        comb,
        ground.x + (column - half) * RISE_PITCH,
        ground.y + (row - half) * RISE_PITCH,
        dimensionsInUse,
      );
      field[row * side + column] = cappingRise(content, dimensionsInUse);
    }
  }
  /** Combines every value with its neighbours, first along rows and then columns. */
  const sweep = (reach: number, combine: (values: number[]) => number): void => {
    for (const [stride, across] of [
      [1, side],
      [side, 1],
    ] as const) {
      const swept = new Float64Array(field.length);
      for (let line = 0; line < side; line += 1) {
        for (let at = 0; at < side; at += 1) {
          const values: number[] = [];
          for (
            let near = Math.max(0, at - reach);
            near <= Math.min(side - 1, at + reach);
            near += 1
          )
            values.push(field[line * across + near * stride] as number);
          swept[line * across + at * stride] = combine(values);
        }
      }
      field = swept;
    }
  };
  sweep(RISE_SPREAD_STEPS, (values) => Math.max(...values));
  sweep(RISE_BLUR_STEPS, (values) => values.reduce((a, b) => a + b, 0) / values.length);

  return (x, y) => {
    const limit = (value: number): number => Math.min(side - 1.001, Math.max(0, value));
    const column = limit((x - ground.x) / RISE_PITCH + half);
    const row = limit((y - ground.y) / RISE_PITCH + half);
    const left = Math.floor(column);
    const low = Math.floor(row);
    const at = (r: number, c: number): number => field[r * side + c] as number;
    const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
    return mix(
      mix(at(low, left), at(low, left + 1), column - left),
      mix(at(low + 1, left), at(low + 1, left + 1), column - left),
      row - low,
    );
  };
}
