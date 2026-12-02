import { describe, expect, it } from 'vitest';
import rawDimensions from '../../shared/dimensions.json';
import {
  broodBoxExternalSize,
  broodBoxExternalSizeMetres,
  broodFramesFit,
  broodFramesSpan,
  broodFramesTopBarsFit,
  dimensions,
  millimetresToMetres,
  parseDimensions,
} from './dimensions';

describe('dimensions.json', () => {
  it('loads the brood box measurements from the shared file', () => {
    expect(dimensions.units).toBe('millimetres');
    expect(dimensions.broodBox.internalLength).toBeGreaterThan(0);
    expect(dimensions.broodBox.internalWidth).toBeGreaterThan(0);
    expect(dimensions.broodBox.wallHeight).toBeGreaterThan(0);
    expect(dimensions.broodBox.frameCount).toBe(10);
  });

  it('fits ten brood frames at the configured frame spacing', () => {
    const box = dimensions.broodBox;
    expect(broodFramesSpan(box)).toBe(box.frameCount * box.frameSpacing);
    expect(broodFramesFit(box)).toBe(true);
    expect(broodFramesTopBarsFit(box)).toBe(true);
  });

  it('derives the external brood box size including walls and floor', () => {
    const box = dimensions.broodBox;
    expect(broodBoxExternalSize(box)).toEqual({
      length: box.internalLength + 2 * box.wallThickness,
      width: box.internalWidth + 2 * box.wallThickness,
      height: box.wallHeight + box.floorThickness,
    });
  });

  it('converts millimetres to metres for the 3D scene', () => {
    const box = dimensions.broodBox;
    const external = broodBoxExternalSize(box);
    const metres = broodBoxExternalSizeMetres(box);
    expect(millimetresToMetres(1000)).toBe(1);
    expect(metres.length).toBeCloseTo(external.length / 1000);
    expect(metres.width).toBeCloseTo(external.width / 1000);
    expect(metres.height).toBeCloseTo(external.height / 1000);
  });

  it('rejects malformed files instead of silently using bad numbers', () => {
    expect(() => parseDimensions(null)).toThrow();
    expect(() => parseDimensions({ units: 'metres', broodBox: {} })).toThrow();
    expect(() =>
      parseDimensions({
        units: 'millimetres',
        broodBox: { ...rawDimensions.broodBox, frameCount: 10.5 },
      }),
    ).toThrow();
  });
});
