import { describe, expect, it } from 'vitest';
import { beesPerFace, frameBees } from './bees';
import {
  broodComb,
  cappingRise,
  combContentAt,
  combFaceSize,
  combFoundationTop,
  SPRING_COLONY_SEED,
} from './comb';
import { dimensions } from './dimensions';

/** The central brood frames of the fixed spring colony, numbered from 1. */
const CENTRAL_BROOD_FRAME = 5;

describe('frame bees (SPEC §5, ADR 0004)', () => {
  it('gives each face of a central brood frame about 1000 workers', () => {
    expect(beesPerFace('brood', CENTRAL_BROOD_FRAME)).toBe(1000);

    const bees = frameBees('brood', CENTRAL_BROOD_FRAME);
    expect(bees.front).toHaveLength(1000);
    expect(bees.back).toHaveLength(1000);
    for (const bee of [...bees.front, ...bees.back]) {
      expect(bee.type).toBe('worker');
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
