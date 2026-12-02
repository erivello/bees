import { describe, expect, it } from 'vitest';
import { dimensions, millimetresToMetres } from './dimensions';
import { hiveCentreMetres, hiveExternalSize, hiveExternalSizeMetres, hiveLayout } from './hive';

const mm = millimetresToMetres;
const EPSILON = 1e-9;

interface BoxBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

function baseBox(
  centre: { x: number; y: number; z: number },
  length: number,
  height: number,
  depth: number,
): BoxBounds {
  return {
    minX: centre.x - length / 2,
    maxX: centre.x + length / 2,
    minY: centre.y,
    maxY: centre.y + height,
    minZ: centre.z - depth / 2,
    maxZ: centre.z + depth / 2,
  };
}

function overlaps(a: BoxBounds, b: BoxBounds): boolean {
  return (
    a.minX < b.maxX - EPSILON &&
    a.maxX > b.minX + EPSILON &&
    a.minY < b.maxY - EPSILON &&
    a.maxY > b.minY + EPSILON &&
    a.minZ < b.maxZ - EPSILON &&
    a.maxZ > b.minZ + EPSILON
  );
}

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

  it('stacks the brood box on the bottom board with the frames at its base', () => {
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

  it('seats the reducer in the entrance gap without overlapping the landing board', () => {
    const layout = hiveLayout();
    const { bottomBoard, landingBoard, entranceReducer } = dimensions;

    const reducer = baseBox(
      layout.entranceReducer,
      mm(entranceReducer.width),
      mm(entranceReducer.height),
      mm(entranceReducer.thickness),
    );
    const landing = baseBox(
      layout.landingBoard,
      mm(landingBoard.length),
      mm(landingBoard.thickness),
      mm(landingBoard.depth),
    );
    const entranceGap = {
      minX: -mm(entranceReducer.width / 2),
      maxX: mm(entranceReducer.width / 2),
      minY: mm(bottomBoard.height - entranceReducer.height),
      maxY: mm(bottomBoard.height),
      minZ: mm(bottomBoard.width / 2 - bottomBoard.rimWidth),
      maxZ: mm(bottomBoard.width / 2),
    };

    expect(overlaps(reducer, landing)).toBe(false);
    expect(reducer.minX).toBeGreaterThanOrEqual(entranceGap.minX - EPSILON);
    expect(reducer.maxX).toBeLessThanOrEqual(entranceGap.maxX + EPSILON);
    expect(reducer.minY).toBeGreaterThanOrEqual(entranceGap.minY - EPSILON);
    expect(reducer.maxY).toBeLessThanOrEqual(entranceGap.maxY + EPSILON);
    expect(reducer.minZ).toBeGreaterThanOrEqual(entranceGap.minZ - EPSILON);
    expect(reducer.maxZ).toBeLessThanOrEqual(entranceGap.maxZ + EPSILON);
    expect(landing.minZ).toBeCloseTo(entranceGap.maxZ, 6);
    expect(landing.maxY).toBeLessThanOrEqual(entranceGap.minY + EPSILON);
    expect(landing.maxY).toBeCloseTo(entranceGap.minY, 6);
    expect(layout.landingBoard.y).toBeCloseTo(
      mm(bottomBoard.height - entranceReducer.height - landingBoard.thickness),
      6,
    );
    expect(layout.entranceReducer.y).toBeCloseTo(
      mm(bottomBoard.height - entranceReducer.height),
      6,
    );
  });

  it('stacks the queen excluder, super, inner cover and roof above the brood box', () => {
    const layout = hiveLayout();
    const { bottomBoard, broodBox, queenExcluder, superBox, innerCover, roof } = dimensions;

    const broodBoxTop = bottomBoard.height + broodBox.wallHeight;
    const queenExcluderTop = broodBoxTop + queenExcluder.thickness;
    const superBoxTop = queenExcluderTop + superBox.wallHeight;
    const innerCoverTop = superBoxTop + innerCover.thickness;

    const roofSkirtHeight = roof.height - roof.sheetThickness;
    const roofSheetBottom = innerCoverTop;

    expect(layout.queenExcluder.y).toBeCloseTo(mm(broodBoxTop), 6);
    expect(layout.superBox.y).toBeCloseTo(mm(queenExcluderTop), 6);
    expect(layout.innerCover.y).toBeCloseTo(mm(superBoxTop), 6);

    expect(layout.roof.y).toBeCloseTo(mm(roofSheetBottom - roofSkirtHeight), 6);
    expect(layout.roof.y + mm(roofSkirtHeight)).toBeCloseTo(mm(roofSheetBottom), 6);
    expect(layout.roof.y).toBeLessThan(mm(superBoxTop));
    expect(layout.roof.y + mm(roof.height)).toBeCloseTo(mm(hiveExternalSize().height), 6);
  });

  it('places ten super frames at the configured spacing inside the super', () => {
    const layout = hiveLayout();
    const offsets = layout.superFrames.map((frame) => frame.z);

    expect(offsets).toHaveLength(dimensions.superBox.frameCount);

    offsets.slice(1).forEach((offset, index) => {
      const previous = offsets[index] ?? 0;
      expect(offset - previous).toBeCloseTo(mm(dimensions.superBox.frameSpacing), 6);
    });

    const halfInternalWidth = mm(dimensions.superBox.internalWidth) / 2;
    const halfTopBarDepth = mm(dimensions.superFrame.topBarDepth) / 2;
    for (const position of layout.superFrames) {
      expect(position.y).toBeCloseTo(layout.superBox.y, 6);
      expect(Math.abs(position.z) + halfTopBarDepth).toBeLessThanOrEqual(halfInternalWidth);
    }
  });

  it('reports the full assembled footprint and centre in metres', () => {
    const size = hiveExternalSize();
    const metres = hiveExternalSizeMetres();
    const centre = hiveCentreMetres();
    const { bottomBoard, broodBox, queenExcluder, superBox, innerCover, roof } = dimensions;

    expect(metres.length).toBeCloseTo(mm(size.length), 6);
    expect(metres.width).toBeCloseTo(mm(size.width), 6);
    expect(metres.height).toBeCloseTo(mm(size.height), 6);
    expect(metres.width).toBeCloseTo(mm(bottomBoard.width + dimensions.landingBoard.depth), 6);
    expect(metres.length).toBeCloseTo(mm(roof.length), 6);
    expect(metres.height).toBeCloseTo(
      mm(
        bottomBoard.height +
          broodBox.wallHeight +
          queenExcluder.thickness +
          superBox.wallHeight +
          innerCover.thickness +
          roof.sheetThickness,
      ),
      6,
    );
    expect(centre.y).toBeCloseTo(metres.height / 2, 6);
  });
});
