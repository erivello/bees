import { describe, expect, it } from 'vitest';
import { dimensions, millimetresToMetres } from './dimensions';
import { hiveCentreMetres, hiveExternalSizeMetres } from './hive';
import { REMOVAL_ORDER, removableComponentSizes, restingPositions } from './hive-opening';
import { shadowCastersBoundsMetres, shouldCastShadows } from './shadow';

describe('shadow casters bounds', () => {
  const bounds = shadowCastersBoundsMetres();

  it('contains the closed hive and the room to lift a component above it', () => {
    const size = hiveExternalSizeMetres();
    const centre = hiveCentreMetres();

    expect(bounds.min.y).toBe(0);
    expect(bounds.min.x).toBeLessThanOrEqual(centre.x - size.length / 2);
    expect(bounds.max.x).toBeGreaterThanOrEqual(centre.x + size.length / 2);
    expect(bounds.min.z).toBeLessThanOrEqual(centre.z - size.width / 2);
    expect(bounds.max.z).toBeGreaterThanOrEqual(centre.z + size.width / 2);
    expect(bounds.max.y).toBeCloseTo(
      size.height + millimetresToMetres(dimensions.inspection.liftHeight),
      6,
    );
  });

  it('contains every component set down beside the hive', () => {
    const sizes = removableComponentSizes();
    const resting = restingPositions();

    for (const component of REMOVAL_ORDER) {
      const { x, z } = resting[component];
      const halfLength = millimetresToMetres(sizes[component].length) / 2;
      const halfWidth = millimetresToMetres(sizes[component].width) / 2;

      expect(bounds.min.x).toBeLessThanOrEqual(x - halfLength);
      expect(bounds.max.x).toBeGreaterThanOrEqual(x + halfLength);
      expect(bounds.min.z).toBeLessThanOrEqual(z - halfWidth);
      expect(bounds.max.z).toBeGreaterThanOrEqual(z + halfWidth);
    }
  });

  it('is far smaller than the 10 m default shadow area', () => {
    const across = Math.hypot(
      bounds.max.x - bounds.min.x,
      bounds.max.y - bounds.min.y,
      bounds.max.z - bounds.min.z,
    );
    expect(across).toBeLessThan(4);
  });
});

describe('night shadow pass', () => {
  it('skips the shadow pass when the tier has no shadows', () => {
    expect(shouldCastShadows('none', 3)).toBe(false);
  });

  it('skips the shadow pass when the sun is down and its intensity is zero', () => {
    expect(shouldCastShadows('soft', 0)).toBe(false);
    expect(shouldCastShadows('simple', 0)).toBe(false);
    expect(shouldCastShadows('soft', -1)).toBe(false);
  });

  it('casts shadows while the sun lights the scene at a tier that has them', () => {
    expect(shouldCastShadows('soft', 2.4)).toBe(true);
    expect(shouldCastShadows('simple', 0.1)).toBe(true);
  });
});
