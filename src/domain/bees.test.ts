import { describe, expect, it } from 'vitest';
import {
  type BeePlacement,
  beeHeadingAt,
  beePositionAt,
  beesPerFace,
  frameBees,
  faceBees,
  prepareFaceBees,
} from './bees';
import {
  broodComb,
  cappingRise,
  combContentAt,
  combFaceSize,
  combFoundationTop,
  SPRING_COLONY_SEED,
  type FrameKind,
} from './comb';
import { dimensions, beeLength } from './dimensions';
import { faceQueenCourt, queenHome } from './queen';

/** The central brood frames of the fixed spring colony, numbered from 1. */
const CENTRAL_BROOD_FRAME = 5;

describe('frame bees (SPEC §5, ADR 0004)', () => {
  it('prepares placement and bounded route slices in separate steps with the same result', () => {
    for (const [kind, frame, face] of [
      ['brood', 4, 'front'],
      ['brood', 1, 'back'],
      ['super', 5, 'front'],
    ] as const) {
      const preparation = prepareFaceBees(kind, frame, face);
      expect(preparation.stage).toBe('pending');
      expect(preparation.bees).toBeNull();
      if (kind === 'brood' && frame === 4) {
        // A crowded face chooses where its drones stand in a step of its own.
        expect(preparation.step()).toBe(false);
        expect(preparation.stage).toBe('drones');
        expect(preparation.bees).toBeNull();
      }
      expect(preparation.step()).toBe(false);
      expect(preparation.stage).toBe('placement');
      expect(preparation.bees).toBeNull();
      if (kind === 'brood' && frame === 4) {
        expect(preparation.step()).toBe(false);
        expect(preparation.stage).toBe('routes');
      }
      expect(preparation.step()).toBe(true);
      expect(preparation.stage).toBe('ready');
      expect(preparation.bees).toEqual(faceBees(kind, frame, face));
      expect(preparation.step()).toBe(true);
      preparation.dispose();
      expect(preparation.bees).toBeNull();
      expect(preparation.step()).toBe(false);
    }
  });

  it('builds the queen and her court in a step of their own, on her face only', () => {
    const { frameNumber, face } = queenHome();
    const preparation = prepareFaceBees('brood', frameNumber, face);
    expect(preparation.step()).toBe(false);
    expect(preparation.stage).toBe('court');
    expect(preparation.court?.stops).toEqual(faceQueenCourt('brood', frameNumber, face)?.stops);
    expect(preparation.step()).toBe(false);
    expect(preparation.stage).toBe('drones');
    preparation.dispose();
    expect(preparation.court).toBeNull();

    const other = prepareFaceBees('brood', frameNumber, face === 'front' ? 'back' : 'front');
    other.step();
    expect(other.stage).toBe('drones');
    expect(other.court).toBeNull();
  });

  it('can abandon placement or a route slice without producing a partial swarm', () => {
    for (const steps of [0, 1, 2, 3]) {
      const preparation = prepareFaceBees('brood', 4, 'back');
      for (let index = 0; index < steps; index += 1) preparation.step();
      preparation.dispose();
      expect(preparation.stage).toBe('disposed');
      expect(preparation.bees).toBeNull();
      expect(preparation.step()).toBe(false);
    }
  });

  it('gives each face of a central brood frame about 1000 bees, mostly workers', () => {
    expect(beesPerFace('brood', CENTRAL_BROOD_FRAME)).toBe(1000);

    const bees = frameBees('brood', CENTRAL_BROOD_FRAME);
    expect(bees.front).toHaveLength(1000);
    expect(bees.back).toHaveLength(1000);
    for (const face of [bees.front, bees.back]) {
      const workers = face.filter((bee) => bee.type === 'worker');
      expect(workers.length).toBeGreaterThan(900);
      expect(workers.length).toBeLessThan(1000);
    }
  });

  it('puts fewer workers on side frames, stores frames and super frames', () => {
    const central = beesPerFace('brood', CENTRAL_BROOD_FRAME);

    expect(beesPerFace('brood', 1)).toBeLessThan(central);
    expect(beesPerFace('brood', 2)).toBeLessThan(central);
    expect(beesPerFace('super', 5)).toBeLessThan(beesPerFace('brood', 1));
    expect(frameBees('brood', 1).front.length).toBeLessThan(frameBees('brood', 5).front.length);
    expect(frameBees('super', 5).front.length).toBeLessThan(frameBees('brood', 5).front.length);
  });

  it('is deterministic: the same seed gives identical bees', () => {
    for (const [kind, frameNumber] of [
      ['brood', CENTRAL_BROOD_FRAME],
      ['brood', 1],
      ['super', 4],
    ] as const) {
      expect(frameBees(kind, frameNumber)).toEqual(frameBees(kind, frameNumber));
    }
  });

  it('is driven by the seed: another seed gives other bees', () => {
    const spring = frameBees('brood', CENTRAL_BROOD_FRAME);

    expect(frameBees('brood', CENTRAL_BROOD_FRAME, SPRING_COLONY_SEED)).toEqual(spring);
    const other = frameBees('brood', CENTRAL_BROOD_FRAME, SPRING_COLONY_SEED + 1);
    expect(other.front).toHaveLength(spring.front.length);
    expect(other.front).not.toEqual(spring.front);
  });

  it('stands the bees on the cappings, not inside them', () => {
    const { width, height } = combFaceSize('brood');
    const comb = broodComb(CENTRAL_BROOD_FRAME, 'front');
    const bees = frameBees('brood', CENTRAL_BROOD_FRAME).front;

    for (const bee of bees) {
      const under = combContentAt(comb, (bee.u * width) / 2, (bee.v * height) / 2);
      expect(bee.rise).toBeGreaterThanOrEqual(cappingRise(under));
    }
    expect(bees.some((bee) => bee.rise === 0)).toBe(true);
    expect(bees.some((bee) => bee.rise > 0)).toBe(true);
  });

  it('keeps every worker on its comb face, sized and turned by the seed', () => {
    const bees = frameBees('brood', CENTRAL_BROOD_FRAME);

    for (const bee of [...bees.front, ...bees.back]) {
      expect(bee.u).toBeGreaterThanOrEqual(-1);
      expect(bee.u).toBeLessThanOrEqual(1);
      expect(bee.v).toBeGreaterThanOrEqual(-1);
      expect(bee.v).toBeLessThanOrEqual(1);
      expect(bee.heading).toBeGreaterThanOrEqual(0);
      expect(bee.heading).toBeLessThan(Math.PI * 2);
      expect(bee.scale).toBeGreaterThan(0.85);
      expect(bee.scale).toBeLessThan(1.15);
    }
  });

  it('keeps the side frames being drawn to their new comb at the top', () => {
    const bees = frameBees('brood', 1);

    const foundationTop = combFoundationTop();
    for (const bee of [...bees.front, ...bees.back]) {
      expect(bee.v).toBeGreaterThanOrEqual(foundationTop);
    }
  });

  it('mixes stationary workers with walkers whose seeded paths uncover cells', () => {
    const bees = frameBees('brood', CENTRAL_BROOD_FRAME).front;
    const walkers = bees.filter((bee) => bee.walk.radius > 0);
    expect(walkers.length).toBeGreaterThan(150);
    expect(walkers.length).toBeLessThan(300);
    expect(walkers.every((bee) => bee.walk.radius >= dimensions.comb.cellSize * 1.15)).toBe(true);
    expect(bees.some((bee) => bee.walk.radius === 0)).toBe(true);
    expect(
      bees.filter((bee) => bee.walk.radius === 0).every((bee) => bee.walk.phase === bee.heading),
    ).toBe(true);
    expect(walkers.some((bee) => bee.walk.speed < 0)).toBe(true);
    expect(walkers.some((bee) => bee.walk.speed > 0)).toBe(true);
    const walker = walkers.find((bee) => bee.walk.radius > dimensions.comb.cellSize);
    expect(walker).toBeDefined();
    if (walker) {
      const start = beePositionAt(walker, 0, 'brood');
      const later = beePositionAt(walker, Math.PI / Math.abs(walker.walk.speed), 'brood');
      const { width, height } = combFaceSize('brood');
      expect(
        Math.hypot(((start.u - later.u) * width) / 2, ((start.v - later.v) * height) / 2),
      ).toBeGreaterThan(dimensions.comb.cellSize);
    }
  });

  it('limits fused centres on a crowded brood face after walking', () => {
    const closeCentresMillimetres = 3;
    const bees = frameBees('brood', 4).front;
    const { width, height } = combFaceSize('brood');
    const closePairs = (seconds: number): number => {
      const positions = bees.map((bee) => beePositionAt(bee, seconds, 'brood'));
      let pairs = 0;
      for (let first = 0; first < positions.length; first += 1) {
        for (let second = first + 1; second < positions.length; second += 1) {
          const a = positions[first] as { u: number; v: number };
          const b = positions[second] as { u: number; v: number };
          const dx = ((a.u - b.u) * width) / 2;
          const dy = ((a.v - b.v) * height) / 2;
          if (dx * dx + dy * dy < closeCentresMillimetres ** 2) pairs += 1;
        }
      }
      return pairs;
    };
    expect(bees.filter((bee) => bee.walk.radius > 0).length).toBeGreaterThan(100);
    expect(closePairs(0)).toBe(0);
    expect(closePairs(5)).toBeLessThanOrEqual(10);
    expect(closePairs(10)).toBeLessThanOrEqual(20);
  });

  it('faces the tangent of travel in either direction, including after a full lap', () => {
    const walkers = frameBees('brood', CENTRAL_BROOD_FRAME).front.filter(
      (bee) => bee.walk.radius > 0,
    );
    const { width, height } = combFaceSize('brood');
    for (const bee of walkers) {
      for (const seconds of [0, 2, 9, 25]) {
        const before = beePositionAt(bee, seconds, 'brood');
        const after = beePositionAt(bee, seconds + 0.001, 'brood');
        const heading = beeHeadingAt(bee, seconds);
        const dx = (after.u - before.u) * width;
        const dy = (after.v - before.v) * height;
        const agreement = (dx * Math.cos(heading) - dy * Math.sin(heading)) / Math.hypot(dx, dy);
        expect(agreement).toBeGreaterThan(0.999);
      }
    }
  });

  it('clears capped cells throughout each route over brood, pollen and honey', () => {
    const comb = broodComb(CENTRAL_BROOD_FRAME, 'front');
    const { width, height } = combFaceSize('brood');
    for (const bee of frameBees('brood', CENTRAL_BROOD_FRAME).front) {
      if (bee.walk.radius === 0) continue;
      for (let sample = 0; sample < 32; sample += 1) {
        const seconds = (sample * 2 * Math.PI) / (32 * Math.abs(bee.walk.speed));
        const { u, v } = beePositionAt(bee, seconds, 'brood');
        expect(bee.rise).toBeGreaterThanOrEqual(
          cappingRise(combContentAt(comb, (u * width) / 2, (v * height) / 2)),
        );
      }
    }
  });

  it('keeps the full path within the drawn comb on both faces and every frame role', () => {
    for (const [kind, number] of [
      ['brood', 1],
      ['brood', dimensions.broodBox.frameCount],
      ['brood', 2],
      ['brood', 5],
      ['super', 5],
    ] as const) {
      for (const bees of Object.values(frameBees(kind, number))) {
        const bottom =
          kind === 'brood' && (number === 1 || number === dimensions.broodBox.frameCount)
            ? combFoundationTop()
            : -1;
        for (const bee of bees) {
          for (let step = 0; step < 20; step += 1) {
            const { u, v } = beePositionAt(bee, step * 0.4, kind);
            expect(Math.abs(u)).toBeLessThanOrEqual(1);
            expect(v).toBeLessThanOrEqual(1);
            expect(v).toBeGreaterThanOrEqual(bottom);
            if (bee.walk.radius > 0) {
              // The head and tail must also remain inside as the body turns.
              const half = beeLength(dimensions.workerBee) / 2;
              const heading = beeHeadingAt(bee, step * 0.4);
              const size = combFaceSize(kind);
              expect(
                Math.abs((u * size.width) / 2) + half * Math.abs(Math.cos(heading)),
              ).toBeLessThanOrEqual(size.width / 2 + 0.001);
              expect(
                (v * size.height) / 2 - half * Math.abs(Math.sin(heading)),
              ).toBeGreaterThanOrEqual((bottom * size.height) / 2 - 0.001);
              expect(
                (v * size.height) / 2 + half * Math.abs(Math.sin(heading)),
              ).toBeLessThanOrEqual(size.height / 2 + 0.001);
            }
          }
        }
      }
    }
  });

  it('makes 3–5% of the colony drones, almost none of them in the super (R5.a)', () => {
    const count = (kind: FrameKind, frames: number): { drones: number; all: number } => {
      const bees = Array.from({ length: frames }, (_, index) => frameBees(kind, index + 1)).flatMap(
        ({ front, back }) => [...front, ...back],
      );
      return { drones: bees.filter((bee) => bee.type === 'drone').length, all: bees.length };
    };
    const brood = count('brood', dimensions.broodBox.frameCount);
    const inSuper = count('super', dimensions.superBox.frameCount);

    const share = (brood.drones + inSuper.drones) / (brood.all + inSuper.all);
    expect(share).toBeGreaterThanOrEqual(0.03);
    expect(share).toBeLessThanOrEqual(0.05);
    expect(inSuper.drones / inSuper.all).toBeLessThan(0.005);
    // Drones are part of the bees of a face, not added to them.
    expect(frameBees('brood', CENTRAL_BROOD_FRAME).front).toHaveLength(
      beesPerFace('brood', CENTRAL_BROOD_FRAME),
    );
  });

  it('gathers the drones near the drone brood of every brood face (R5.a)', () => {
    const nearMillimetres = 2 * dimensions.comb.cellSize;
    const { width, height } = combFaceSize('brood');
    for (const number of [3, 4, 5, 6, 7, 8]) {
      for (const face of ['front', 'back'] as const) {
        const comb = broodComb(number, face);
        const isNear = (bee: BeePlacement): boolean => {
          const [x, y] = [(bee.u * width) / 2, (bee.v * height) / 2];
          return [-1, 0, 1].some((dx) =>
            [-1, 0, 1].some(
              (dy) =>
                combContentAt(comb, x + dx * nearMillimetres, y + dy * nearMillimetres) ===
                'droneBrood',
            ),
          );
        };
        const bees = faceBees('brood', number, face);
        const drones = bees.filter((bee) => bee.type === 'drone');
        const workers = bees.filter((bee) => bee.type === 'worker');
        const near = (some: readonly BeePlacement[]): number =>
          some.filter(isNear).length / some.length;
        expect(near(drones)).toBeGreaterThan(0.6);
        expect(near(drones)).toBeGreaterThan(near(workers) * 3);
      }
    }
  });

  it('never stands two drones side by side, inside each other', () => {
    const { width, height } = combFaceSize('brood');
    for (const number of [3, 4, 5, 6, 7, 8]) {
      const drones = faceBees('brood', number, 'front').filter((bee) => bee.type === 'drone');
      for (const [index, one] of drones.entries()) {
        for (const other of drones.slice(index + 1)) {
          const apart = Math.hypot(
            ((one.u - other.u) * width) / 2,
            ((one.v - other.v) * height) / 2,
          );
          expect(apart).toBeGreaterThan(dimensions.droneBee.abdomenWidth);
        }
      }
    }
  });

  it('keeps the longer drones whole on the comb, some walking and some still', () => {
    const half = beeLength(dimensions.droneBee) / 2;
    let walking = 0;
    let still = 0;
    for (const number of [1, 2, 4, 5]) {
      const size = combFaceSize('brood');
      const bottom = number === 1 ? combFoundationTop() : -1;
      for (const bee of faceBees('brood', number, 'front')) {
        if (bee.type !== 'drone') continue;
        if (bee.walk.radius > 0) walking += 1;
        else still += 1;
        for (const seconds of [0, 3, 7, 15]) {
          const { u, v } = beePositionAt(bee, seconds, 'brood');
          const heading = beeHeadingAt(bee, seconds);
          const x = Math.abs((u * size.width) / 2) + half * bee.scale * Math.abs(Math.cos(heading));
          const reach = half * bee.scale * Math.abs(Math.sin(heading));
          expect(x).toBeLessThanOrEqual(size.width / 2 + 0.001);
          expect((v * size.height) / 2 + reach).toBeLessThanOrEqual(size.height / 2 + 0.001);
          expect((v * size.height) / 2 - reach).toBeGreaterThanOrEqual(
            (bottom * size.height) / 2 - 0.001,
          );
        }
      }
    }
    expect(walking).toBeGreaterThan(0);
    expect(still).toBeGreaterThan(walking);
  });

  it('does not put the same workers on the two faces or on other frames', () => {
    const bees = frameBees('brood', CENTRAL_BROOD_FRAME);

    expect(bees.front).not.toEqual(bees.back);
    expect(frameBees('brood', CENTRAL_BROOD_FRAME).front).not.toEqual(frameBees('brood', 4).front);
  });

  it('rejects frames outside their box', () => {
    expect(() => frameBees('brood', 0)).toThrow();
    expect(() => frameBees('brood', dimensions.broodBox.frameCount + 1)).toThrow();
    expect(() => frameBees('super', 0)).toThrow();
    expect(() => frameBees('super', dimensions.superBox.frameCount + 1)).toThrow();
  });
});
