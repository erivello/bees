import { describe, expect, it } from 'vitest';
import { focusDistanceAlongView } from './focus';

describe('depth-of-field focus distance', () => {
  it('measures the distance along the view direction, not the straight line', () => {
    const camera = { x: 0, y: 0, z: 0 };
    const forward = { x: 0, y: 0, z: -1 };

    expect(focusDistanceAlongView(camera, forward, { x: 0, y: 0, z: -3 })).toBe(3);
    expect(focusDistanceAlongView(camera, forward, { x: 5, y: 2, z: -3 })).toBe(3);
  });

  it('clamps a target behind the camera to zero', () => {
    const camera = { x: 1, y: 2, z: 3 };
    const forward = { x: 0, y: 0, z: -1 };

    expect(focusDistanceAlongView(camera, forward, { x: 1, y: 2, z: 5 })).toBe(0);
  });

  it('follows the camera orientation', () => {
    const camera = { x: 0, y: 0, z: 0 };
    const toTheRight = { x: 1, y: 0, z: 0 };

    expect(focusDistanceAlongView(camera, toTheRight, { x: 4, y: 0, z: 0 })).toBe(4);
  });
});
