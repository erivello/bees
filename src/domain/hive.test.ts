import { describe, expect, it } from 'vitest';
import { dimensions, millimetresToMetres } from './dimensions';
import { hiveCentreMetres, hiveExternalSize, hiveExternalSizeMetres, hiveLayout } from './hive';

const mm = millimetresToMetres;

describe('hive layout', () => {
  it('places ten frames at the configured spacing inside the brood box', () => {
    const layout = hiveLayout();
    const offsets = layout.frames.map((frame) => frame.z);

    expect(offsets).toHaveLength(dimensions.broodBox.frameCount);

    offsets.slice(1).forEach((offset, index) => {
      const previous = offsets[index] ?? 0;
      expect(offset - previous).toBeCloseTo(mm(dimensions.broodBox.frameSpacing), 6);
    });

    const halfInternalWidth = mm(dimensions.broodBox.internalWidth) / 2;
    for (const offset of offsets) {
      expect(Math.abs(offset)).toBeLessThanOrEqual(halfInternalWidth);
    }
  });

  it('stacks the brood box on the bottom board with the frames on the screen', () => {
    const layout = hiveLayout();
    const frameY = mm(dimensions.bottomBoard.height);

    expect(layout.bottomBoard).toEqual({ x: 0, y: 0, z: 0 });
    expect(layout.tray).toEqual({ x: 0, y: 0, z: 0 });
    expect(layout.broodBox.y).toBeCloseTo(mm(dimensions.bottomBoard.height), 6);

    for (const frame of layout.frames) {
      expect(frame.y).toBeCloseTo(frameY, 6);
      expect(frame.x).toBe(0);
    }
  });

  it('puts the landing board and entrance reducer in front of the bottom board', () => {
    const layout = hiveLayout();
    const front = mm(dimensions.bottomBoard.width / 2);

    expect(layout.landingBoard.z).toBeGreaterThan(front);
    expect(layout.entranceReducer.z).toBeGreaterThan(front);
    expect(layout.landingBoard.y).toBeCloseTo(
      mm(dimensions.bottomBoard.height - dimensions.landingBoard.thickness),
      6,
    );
    expect(layout.entranceReducer.y).toBeCloseTo(
      mm(dimensions.bottomBoard.height - dimensions.entranceReducer.height),
      6,
    );
  });

  it('reports the full assembled footprint and centre in metres', () => {
    const size = hiveExternalSize();
    const metres = hiveExternalSizeMetres();
    const centre = hiveCentreMetres();

    expect(metres.length).toBeCloseTo(mm(size.length), 6);
    expect(metres.width).toBeCloseTo(mm(size.width), 6);
    expect(metres.height).toBeCloseTo(mm(size.height), 6);
    expect(metres.width).toBeCloseTo(
      mm(dimensions.bottomBoard.width + dimensions.landingBoard.depth),
      6,
    );
    expect(metres.height).toBeCloseTo(
      mm(dimensions.bottomBoard.height + dimensions.broodBox.wallHeight),
      6,
    );
    expect(centre.y).toBeCloseTo(metres.height / 2, 6);
  });
});
