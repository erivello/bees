import { describe, expect, it } from 'vitest';
import { broodFrameCentres, dimensions } from '../../domain/dimensions';
import { frameLabel } from './frame-label';

describe('held frame label', () => {
  it('numbers the slots from the left looking at the entrance', () => {
    const centres = broodFrameCentres(dimensions.broodBox);

    // Facing the entrance from outside, the beekeeper's left is -X, so the
    // first slot is frame 1 and the frame numbers grow to the right.
    expect(centres[0]).toBeLessThan(0);
    expect(centres[centres.length - 1]).toBeGreaterThan(0);
    expect(frameLabel('brood', 1, centres.length)).toBe('Nido — telaino 1 di 10');
  });

  it('names a brood frame by its number from the left looking at the entrance (R10.a)', () => {
    expect(frameLabel('brood', 1, 10)).toBe('Nido — telaino 1 di 10');
    expect(frameLabel('brood', 4, 10)).toBe('Nido — telaino 4 di 10');
    expect(frameLabel('brood', 10, 10)).toBe('Nido — telaino 10 di 10');
  });

  it('names a super frame (R10.a)', () => {
    expect(frameLabel('super', 2, 9)).toBe('Melario — telaino 2 di 9');
  });
});
