import { describe, expect, it } from 'vitest';
import { bodyAt, bodySizes, overlap, type Body, type BeeType } from './bee-body';
import { beeHeadingAt, beePositionAt, beesPerFace, faceBees } from './bees';
import {
  broodComb,
  cappingRise,
  combContentAt,
  combFaceSize,
  SPRING_COLONY_SEED,
  springFrameRole,
  type CellContent,
} from './comb';
import { dimensions } from './dimensions';
import {
  createQueenCourt,
  faceQueenCourt,
  QUEEN_BIRTH_YEAR,
  queenHome,
  queenMarkColour,
  type CourtPose,
  type QueenCourt,
} from './queen';

const SIZES = bodySizes(dimensions);
const BROOD: readonly CellContent[] = ['egg', 'youngLarva', 'matureLarva', 'cappedBrood'];
const BROOD_FRAMES = [3, 4, 5, 6, 7, 8];
const FACES = ['front', 'back'] as const;
const SEEDS = Array.from({ length: 12 }, (_, index) => SPRING_COLONY_SEED + index);

/** Every face a queen could live on, each with a seed of its own. */
const COURTS: readonly QueenCourt[] = BROOD_FRAMES.flatMap((frameNumber, frame) =>
  FACES.map((face, side) =>
    createQueenCourt({ frameNumber, face }, SPRING_COLONY_SEED + frame * 2 + side),
  ),
);

/** Moments spread over a whole loop and a little past the point where it closes. */
function moments(court: QueenCourt, step: number): number[] {
  return Array.from({ length: Math.ceil((court.period * 1.1) / step) }, (_, index) => index * step);
}

function bodyOf(type: BeeType, { x, y, heading }: CourtPose): Body {
  return bodyAt(SIZES[type], x, y, heading);
}

/** The angle between two directions, from 0 to half a turn. */
function between(one: number, other: number): number {
  return Math.abs(Math.atan2(Math.sin(one - other), Math.cos(one - other)));
}

describe('queen mark (SPEC §5.1)', () => {
  it('follows the international colours of the year of birth', () => {
    const colours = [2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030].map(
      queenMarkColour,
    );
    const cycle = ['white', 'yellow', 'red', 'green', 'blue'];
    expect(colours).toEqual([...cycle, ...cycle]);
    expect(() => queenMarkColour(2025.5)).toThrow();
  });

  it('marks the queen of this colony, born in 2025, in blue (R3)', () => {
    expect(QUEEN_BIRTH_YEAR).toBe(2025);
    expect(queenMarkColour(QUEEN_BIRTH_YEAR)).toBe('blue');
  });
});

describe('queen home (R8)', () => {
  it('is always the same central brood frame and face for a seed, with eggs on it', () => {
    for (const seed of SEEDS) {
      const home = queenHome(seed);
      expect(queenHome(seed)).toEqual(home);
      expect(springFrameRole(home.frameNumber)).toBe('brood');
      expect(broodComb(home.frameNumber, home.face).cells).toContain('egg');
    }
    // The seed really decides: over a few seeds she is found in different places.
    const places = new Set(SEEDS.map((seed) => JSON.stringify(queenHome(seed))));
    expect(places.size).toBeGreaterThan(3);
  });

  it('gives the whole colony exactly one queen, never in the super', () => {
    for (const seed of SEEDS.slice(0, 4)) {
      const count = (kind: 'brood' | 'super', frames: number): number =>
        Array.from({ length: frames }, (_, index) => index + 1)
          .flatMap((number) => FACES.map((face) => faceQueenCourt(kind, number, face, seed)))
          .filter((court) => court !== null).length;
      expect(count('brood', dimensions.broodBox.frameCount)).toBe(1);
      expect(count('super', dimensions.superBox.frameCount)).toBe(0);
    }
  });
});

describe('queen walk (R9)', () => {
  it('is deterministic and starts on an egg', () => {
    for (const court of COURTS) {
      const again = createQueenCourt(court, SPRING_COLONY_SEED);
      expect(again.stops).toEqual(createQueenCourt(court, SPRING_COLONY_SEED).stops);
      expect(court.stops[0]?.content).toBe('egg');
      const start = court.queenAt(0);
      expect(start.x).toBeCloseTo(court.stops[0]?.x ?? NaN);
      expect(start.y).toBeCloseTo(court.stops[0]?.y ?? NaN);
    }
  });

  it('goes slowly from cell to cell, pausing on each, and never leaves the brood', () => {
    const { width, height } = combFaceSize('brood');
    for (const court of COURTS) {
      const comb = broodComb(court.frameNumber, court.face);
      const paused = new Set<number>();
      for (const seconds of moments(court, 0.25)) {
        const queen = court.queenAt(seconds);
        expect(queen.speed).toBeLessThan(3);
        expect(Math.abs(queen.x) + SIZES.queen.reach).toBeLessThan(width / 2);
        expect(Math.abs(queen.y) + SIZES.queen.reach).toBeLessThan(height / 2);
        const under = combContentAt(comb, queen.x, queen.y);
        expect(BROOD).toContain(under);
        expect(queen.rise).toBeGreaterThanOrEqual(cappingRise(under) - 1e-9);
        if (queen.speed === 0) {
          const stop = court.stops.findIndex(
            ({ x, y }) => Math.hypot(x - queen.x, y - queen.y) < 1e-6,
          );
          expect(stop).toBeGreaterThanOrEqual(0);
          paused.add(stop);
        }
      }
      expect(paused.size).toBe(court.stops.length);
    }
  });

  it('moves head first without a jump, also where the loop closes', () => {
    const step = 0.02;
    for (const court of COURTS) {
      for (const from of [...moments(court, 1.7), court.period - step / 2]) {
        const before = court.queenAt(from);
        const after = court.queenAt(from + step);
        const [dx, dy] = [after.x - before.x, after.y - before.y];
        expect(Math.hypot(dx, dy) / step).toBeLessThan(3);
        expect(between(before.heading, after.heading) / step).toBeLessThan(0.6);
        expect(after.stride).toBeGreaterThanOrEqual(before.stride);
        if (before.speed > 0.5) {
          expect(between(before.heading, Math.atan2(-dy, dx))).toBeLessThan(0.05);
        }
      }
    }
  });
});

describe('queen court (R9.a)', () => {
  it('keeps 8–12 workers in a ring around her, facing her, at any time', () => {
    for (const court of COURTS) {
      expect(court.members.length).toBeGreaterThanOrEqual(8);
      expect(court.members.length).toBeLessThanOrEqual(12);
      for (const seconds of moments(court, 0.5)) {
        const queen = court.queenAt(seconds);
        const directions = court.members.map((member) => {
          const pose = court.memberAt(member, seconds);
          const [dx, dy] = [queen.x - pose.x, queen.y - pose.y];
          // Beside her a worker is nearer than at her head or tail.
          expect(Math.hypot(dx, dy)).toBeGreaterThan(SIZES.queen.halfWidth + 6);
          expect(Math.hypot(dx, dy)).toBeLessThan(
            SIZES.queen.halfLength + SIZES.worker.halfLength + 6,
          );
          expect(between(pose.heading, Math.atan2(-dy, dx))).toBeLessThan(Math.PI / 9);
          return Math.atan2(-dy, -dx);
        });
        // They stand all around her: no gap as wide as a third of the ring.
        directions.sort((a, b) => a - b);
        directions.forEach((direction, index) => {
          const next = directions[index + 1] ?? (directions[0] as number) + 2 * Math.PI;
          expect(next - direction).toBeLessThan((2 * Math.PI) / 3);
        });
      }
    }
  });

  it('follows her without a jump, no faster than the other bees walk', () => {
    const step = 0.05;
    for (const court of COURTS) {
      for (const member of court.members) {
        for (const from of [...moments(court, 1.3), court.period - step / 2]) {
          const before = court.memberAt(member, from);
          const after = court.memberAt(member, from + step);
          expect(Math.hypot(after.x - before.x, after.y - before.y) / step).toBeLessThan(6.5);
          expect(between(before.heading, after.heading) / step).toBeLessThan(0.4);
          expect(Math.abs(after.rise - before.rise) / step).toBeLessThan(5);
        }
      }
    }
  });

  it('never stands inside the queen, and workers only brush each other', () => {
    for (const court of COURTS) {
      for (const seconds of moments(court, 1)) {
        const queen = bodyOf('queen', court.queenAt(seconds));
        const workers = court.members.map((member) =>
          bodyOf('worker', court.memberAt(member, seconds)),
        );
        workers.forEach((worker, index) => {
          expect(overlap(worker, queen)).toBe(0);
          for (const other of workers.slice(index + 1)) {
            // Summed over nine pairs of points: a fraction of a millimetre each.
            expect(overlap(worker, other)).toBeLessThan(2);
          }
        });
      }
    }
  });
});

describe('the other bees on the face of the queen', () => {
  const SEEDED = SEEDS.slice(0, 6).map((seed) => {
    const { frameNumber, face } = queenHome(seed);
    const court = faceQueenCourt('brood', frameNumber, face, seed) as QueenCourt;
    return { court, bees: faceBees('brood', frameNumber, face, seed) };
  });

  it('counts her and her court among the bees of the face', () => {
    for (const { court, bees } of SEEDED) {
      expect(bees.length + court.members.length + 1).toBe(beesPerFace('brood', court.frameNumber));
      const drones = bees.filter((bee) => bee.type === 'drone').length;
      expect(drones / beesPerFace('brood', court.frameNumber)).toBeCloseTo(0.06, 2);
    }
  });

  it('never stand on her or her court, nor walk through them', () => {
    const { width, height } = combFaceSize('brood');
    for (const { court, bees } of SEEDED) {
      const near = bees.filter(
        ({ u, v }) =>
          Math.hypot((u * width) / 2 - court.ground.x, (v * height) / 2 - court.ground.y) <
          court.ground.radius + 40,
      );
      expect(near.length).toBeGreaterThan(20);
      for (const seconds of moments(court, 1.5)) {
        const party = [
          bodyOf('queen', court.queenAt(seconds)),
          ...court.members.map((member) => bodyOf('worker', court.memberAt(member, seconds))),
        ];
        for (const bee of near) {
          const { u, v } = beePositionAt(bee, seconds, 'brood');
          const body = bodyAt(
            SIZES[bee.type],
            (u * width) / 2,
            (v * height) / 2,
            beeHeadingAt(bee, seconds),
          );
          for (const one of party) expect(overlap(one, body)).toBe(0);
        }
      }
    }
  });
});
