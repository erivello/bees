import { describe, expect, it } from 'vitest';
import { combContentDetail } from './comb-detail';
import { QUALITY_TIERS } from './quality';

describe('comb content detail (R6)', () => {
  it('defines a coarser shape at every tier down the table', () => {
    const full = combContentDetail('high');
    const reduced = combContentDetail('low');
    const minimal = combContentDetail('minimum');

    expect(combContentDetail('medium')).toEqual(full);
    expect(reduced.matureLarvaSpheres).toBeLessThan(full.matureLarvaSpheres);
    expect(minimal.matureLarvaSpheres).toBeLessThan(reduced.matureLarvaSpheres);
    expect(minimal.queenCupLevels).toBeLessThan(full.queenCupLevels);
  });

  it('gives eggs and larvae at least two rings, or they collapse into a line (R6.a)', () => {
    for (const tier of QUALITY_TIERS) {
      const detail = combContentDetail(tier);
      expect(detail.eggRings, tier).toBeGreaterThanOrEqual(2);
      expect(detail.larvaRings, tier).toBeGreaterThanOrEqual(2);
    }
  });

  it('never drops a shape to nothing, so the cells keep their 3D contents (R6.a)', () => {
    for (const tier of QUALITY_TIERS) {
      const detail = combContentDetail(tier);
      for (const value of Object.values(detail)) {
        expect(value, tier).toBeGreaterThanOrEqual(1);
        expect(Number.isInteger(value), tier).toBe(true);
      }
    }
  });
});
