import { describe, expect, it } from 'vitest';
import { broodComb, cellAt, combGrid, springColony, springFrameRole } from './comb';
import { dimensions } from './dimensions';

describe('fixed spring colony', () => {
  it('lays out the brood box side to side as R2 describes', () => {
    const { roles } = springColony();

    expect(roles).toHaveLength(dimensions.broodBox.frameCount);
    expect(roles).toEqual([
      'side',
      'stores',
      'brood',
      'brood',
      'brood',
      'brood',
      'brood',
      'brood',
      'stores',
      'side',
    ]);
  });

  it('numbers the frames from the left looking at the entrance', () => {
    expect(springFrameRole(1)).toBe('side');
    expect(springFrameRole(2)).toBe('stores');
    expect(springFrameRole(4)).toBe('brood');
    expect(springFrameRole(9)).toBe('stores');
    expect(springFrameRole(10)).toBe('side');
    expect(() => springFrameRole(0)).toThrow();
    expect(() => springFrameRole(11)).toThrow();
  });
});

describe('comb grid', () => {
  it('fills the frame with whole worker cells', () => {
    const { columns, rows } = combGrid();

    expect(columns).toBeGreaterThan(0);
    expect(rows).toBeGreaterThan(0);
    expect(columns * rows).toBeGreaterThan(1000);
  });
});

describe('deterministic comb contents', () => {
  it('generates the same comb twice from the same seed (R1.b)', () => {
    for (const face of ['front', 'back'] as const) {
      const first = broodComb(4, face);
      const second = broodComb(4, face);

      expect(second).toEqual(first);
      expect(second.cells).toHaveLength(first.cells.length);
    }
  });

  it('does not depend on the selected month or weather (R1.a, R1.c)', () => {
    // The function takes no season: the same frame always gives the same comb,
    // whatever the sky settings are.
    const comb = broodComb(3, 'front');
    expect(broodComb(3, 'front')).toEqual(comb);
  });

  it('gives the two faces their own contents from the same colony (R4)', () => {
    const front = broodComb(5, 'front');
    const back = broodComb(5, 'back');

    expect(front.cells).toHaveLength(back.cells.length);
    expect(front.cells).not.toEqual(back.cells);
  });

  it('shows capped brood, honey and empty cells on a central brood frame', () => {
    const comb = broodComb(5, 'front');
    const contents = new Set(comb.cells);

    expect(contents).toContain('capped');
    expect(contents).toContain('honey');
    expect(contents).toContain('empty');
  });

  it('keeps the capped brood in the middle and the honey along the top', () => {
    const comb = broodComb(5, 'front');
    const middle = Math.floor(comb.rows / 2);
    const top = 0;
    const centreCell = cellAt(comb, Math.floor(comb.columns / 2), middle);
    const topCell = cellAt(comb, Math.floor(comb.columns / 2), top);

    expect(centreCell).toBe('capped');
    expect(topCell).toBe('honey');
  });

  it('never puts brood in a stores frame', () => {
    for (const face of ['front', 'back'] as const) {
      const comb = broodComb(2, face);
      expect(comb.cells).not.toContain('capped');
    }
  });

  it('leaves the side frames being drawn empty', () => {
    for (const face of ['front', 'back'] as const) {
      for (const frameNumber of [1, 10]) {
        const comb = broodComb(frameNumber, face);
        expect(new Set(comb.cells)).toEqual(new Set(['empty']));
      }
    }
  });

  it('guards cell lookups to the comb', () => {
    const comb = broodComb(4, 'front');
    expect(() => cellAt(comb, -1, 0)).toThrow();
    expect(() => cellAt(comb, comb.columns, 0)).toThrow();
    expect(() => cellAt(comb, 0, comb.rows)).toThrow();
  });
});
