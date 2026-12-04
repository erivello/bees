import { describe, expect, it } from 'vitest';
import {
  dimensions,
  entranceCanopyDrop,
  frameBottomInBox,
  frameTopInBox,
  millimetresToMetres,
  roofFrameOffset,
} from './dimensions';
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
  it('hangs ten brood frames side by side across the width, cold-way', () => {
    const layout = hiveLayout();
    const { broodBox, broodFrame, frameRest } = dimensions;
    const offsets = layout.frames.map((frame) => frame.x);
    const halfFrameThickness = mm(Math.max(broodFrame.topBarDepth, broodFrame.sideBarDepth)) / 2;

    expect(offsets).toHaveLength(broodBox.frameCount);

    offsets.slice(1).forEach((offset, index) => {
      const previous = offsets[index] ?? 0;
      expect(offset - previous).toBeCloseTo(mm(broodBox.frameSpacing), 6);
    });

    const halfInternalWidth = mm(broodBox.internalWidth) / 2;
    for (const frame of layout.frames) {
      expect(Math.abs(frame.x) + halfFrameThickness).toBeLessThanOrEqual(halfInternalWidth);
      expect(frame.z).toBeCloseTo(0, 9);
      expect(frame.y).toBeCloseTo(
        mm(
          dimensions.bottomBoard.runnerHeight +
            dimensions.bottomBoard.height +
            frameBottomInBox(broodBox, frameRest),
        ),
        6,
      );
    }
  });

  it('leaves bee space above the brood top bars and below the bottom bars', () => {
    const layout = hiveLayout();
    const { bottomBoard, broodBox, frameRest, entranceReducer } = dimensions;

    const boxBottom = mm(bottomBoard.runnerHeight + bottomBoard.height);
    const boxTop = mm(bottomBoard.runnerHeight + bottomBoard.height + broodBox.wallHeight);
    const frameTop = mm(
      bottomBoard.runnerHeight + bottomBoard.height + frameTopInBox(broodBox, frameRest),
    );
    const frameBottom = mm(
      bottomBoard.runnerHeight + bottomBoard.height + frameBottomInBox(broodBox, frameRest),
    );
    const screenTop = mm(bottomBoard.runnerHeight + bottomBoard.height - entranceReducer.height);

    expect(boxTop - frameTop).toBeCloseTo(mm(frameRest.beeSpace), 6);
    expect(frameBottom - screenTop).toBeGreaterThanOrEqual(mm(frameRest.beeSpace));
    expect(layout.frames[0]?.y).toBeCloseTo(frameBottom, 6);
    expect(boxBottom).toBeLessThan(frameBottom);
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
      minY: mm(bottomBoard.runnerHeight + bottomBoard.height - entranceReducer.height),
      maxY: mm(bottomBoard.runnerHeight + bottomBoard.height),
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
      mm(
        bottomBoard.runnerHeight +
          bottomBoard.height -
          entranceReducer.height -
          landingBoard.thickness,
      ),
      6,
    );
    expect(layout.entranceReducer.y).toBeCloseTo(
      mm(bottomBoard.runnerHeight + bottomBoard.height - entranceReducer.height),
      6,
    );
  });

  it('stacks the queen excluder, super, inner cover and roof above the brood box', () => {
    const layout = hiveLayout();
    const { bottomBoard, broodBox, queenExcluder, superBox, innerCover, roof } = dimensions;

    const broodBoxTop = bottomBoard.runnerHeight + bottomBoard.height + broodBox.wallHeight;
    const queenExcluderTop = broodBoxTop + queenExcluder.thickness;
    const superBoxTop = queenExcluderTop + superBox.wallHeight;
    const innerCoverTop = superBoxTop + innerCover.height;

    const frameOffset = roofFrameOffset(roof, innerCover);
    const roofBottom = innerCoverTop - frameOffset;

    expect(layout.queenExcluder.y).toBeCloseTo(mm(broodBoxTop), 6);
    expect(layout.superBox.y).toBeCloseTo(mm(queenExcluderTop), 6);
    expect(layout.innerCover.y).toBeCloseTo(mm(superBoxTop), 6);

    // The wooden frame in the roof rests on the inner cover tray...
    expect(layout.roof.y).toBeCloseTo(mm(roofBottom), 6);
    expect(layout.roof.y + mm(frameOffset)).toBeCloseTo(mm(innerCoverTop), 6);
    // ...and the metal skirt reaches down to the top of the super.
    expect(layout.roof.y).toBeCloseTo(mm(superBoxTop), 6);
    expect(layout.roof.y).toBeGreaterThanOrEqual(mm(superBoxTop) - EPSILON);
    expect(layout.roof.y + mm(roof.height)).toBeCloseTo(mm(hiveExternalSize().height), 6);
  });

  it('seats the roof on the tray inner cover without overlapping the super or the cover', () => {
    const layout = hiveLayout();
    const { bottomBoard, broodBox, queenExcluder, superBox, innerCover, roof } = dimensions;

    const superTop =
      bottomBoard.runnerHeight +
      bottomBoard.height +
      broodBox.wallHeight +
      queenExcluder.thickness +
      superBox.wallHeight;
    const coverTop = superTop + innerCover.height;
    const frameOffset = roofFrameOffset(roof, innerCover);
    const frameBottom = layout.roof.y + mm(frameOffset);

    // The metal skirt stops at the super top and the wooden frame rests on
    // the cover top: the two surfaces touch, they do not interpenetrate.
    expect(layout.roof.y).toBeGreaterThanOrEqual(mm(superTop) - EPSILON);
    expect(frameBottom).toBeCloseTo(mm(coverTop), 6);

    // The tray sits inside the roof cavity, clear of the metal skirts.
    const skirtThickness = mm(roof.sheetThickness);
    expect(mm(innerCover.length) / 2 + skirtThickness).toBeLessThanOrEqual(mm(roof.length) / 2);
    expect(mm(innerCover.width) / 2 + skirtThickness).toBeLessThanOrEqual(mm(roof.width) / 2);
    expect(layout.innerCover.y).toBeGreaterThanOrEqual(layout.roof.y - EPSILON);
    expect(layout.innerCover.y + mm(innerCover.height)).toBeLessThanOrEqual(
      layout.roof.y + mm(roof.height) + EPSILON,
    );
  });

  it('hangs nine super frames cold-way, centred over the brood frames', () => {
    const layout = hiveLayout();
    const { superBox, superFrame, queenExcluder, broodBox, frameRest } = dimensions;
    const offsets = layout.superFrames.map((frame) => frame.x);

    expect(offsets).toHaveLength(superBox.frameCount);

    offsets.slice(1).forEach((offset, index) => {
      const previous = offsets[index] ?? 0;
      expect(offset - previous).toBeCloseTo(mm(superBox.frameSpacing), 6);
    });

    const halfInternalWidth = mm(superBox.internalWidth) / 2;
    const halfFrameThickness = mm(Math.max(superFrame.topBarDepth, superFrame.sideBarDepth)) / 2;
    const superFrameBottom = mm(
      broodBox.wallHeight +
        queenExcluder.thickness +
        frameBottomInBox(superBox, frameRest) +
        dimensions.bottomBoard.runnerHeight +
        dimensions.bottomBoard.height,
    );
    const broodFrameTop = mm(
      dimensions.bottomBoard.runnerHeight +
        dimensions.bottomBoard.height +
        frameTopInBox(broodBox, frameRest),
    );

    for (const position of layout.superFrames) {
      expect(position.y).toBeCloseTo(superFrameBottom, 6);
      expect(position.z).toBeCloseTo(0, 9);
      expect(Math.abs(position.x) + halfFrameThickness).toBeLessThanOrEqual(halfInternalWidth);
    }

    const first = offsets[0] ?? 0;
    const last = offsets[offsets.length - 1] ?? 0;
    expect(first).toBeCloseTo(-last, 9);
    expect(superFrameBottom - broodFrameTop).toBeGreaterThanOrEqual(mm(frameRest.beeSpace));
  });

  it('leaves bee space above the super top bars', () => {
    const layout = hiveLayout();
    const { bottomBoard, broodBox, queenExcluder, superBox, frameRest } = dimensions;

    const superBoxTop = mm(
      bottomBoard.runnerHeight +
        bottomBoard.height +
        broodBox.wallHeight +
        queenExcluder.thickness +
        superBox.wallHeight,
    );
    const superFrameTop = mm(
      bottomBoard.runnerHeight +
        bottomBoard.height +
        broodBox.wallHeight +
        queenExcluder.thickness +
        frameTopInBox(superBox, frameRest),
    );

    expect(superBoxTop - superFrameTop).toBeCloseTo(mm(frameRest.beeSpace), 6);
    expect(layout.superBox.y).toBeCloseTo(
      mm(
        bottomBoard.runnerHeight +
          bottomBoard.height +
          broodBox.wallHeight +
          queenExcluder.thickness,
      ),
      6,
    );
  });

  it('keeps the entrance canopy clear of the roof skirts and the entrance parts', () => {
    const layout = hiveLayout();
    const { broodBox, entranceCanopy, entranceReducer, landingBoard } = dimensions;
    const canopyTop =
      layout.broodBox.y +
      mm(
        entranceCanopy.mountHeight +
          entranceCanopy.sheetThickness +
          entranceCanopy.backFlangeHeight,
      );
    const sheetFront = entranceCanopy.mountHeight - entranceCanopyDrop(entranceCanopy);
    const canopyBottom =
      layout.broodBox.y +
      mm(
        Math.min(
          sheetFront - entranceCanopy.frontLipHeight,
          sheetFront + entranceCanopy.sheetThickness - entranceCanopy.sideFlangeHeight,
        ),
      );
    const broodBoxTop = layout.broodBox.y + mm(broodBox.wallHeight);
    const reducerTop = layout.entranceReducer.y + mm(entranceReducer.height);
    const landingTop = layout.landingBoard.y + mm(landingBoard.thickness);

    // The canopy stays on the brood box front wall, below its top edge and so
    // below the roof skirts, which stop at the top of the super.
    expect(canopyTop).toBeLessThan(broodBoxTop);
    expect(canopyTop).toBeLessThan(layout.roof.y);

    // Its lowest metal edges stay above the entrance, and the wooden porch
    // side panels start at the brood box bottom, so the reducer and the
    // landing board below are free to be placed and removed.
    expect(canopyBottom).toBeGreaterThan(reducerTop);
    expect(canopyBottom).toBeGreaterThan(landingTop);
    expect(layout.broodBox.y).toBeGreaterThanOrEqual(reducerTop - EPSILON);
    expect(layout.broodBox.y).toBeGreaterThanOrEqual(landingTop - EPSILON);
  });

  it('reports the full assembled footprint and centre in metres', () => {
    const size = hiveExternalSize();
    const metres = hiveExternalSizeMetres();
    const centre = hiveCentreMetres();
    const { bottomBoard, broodBox, queenExcluder, superBox, innerCover, roof, landingBoard } =
      dimensions;

    expect(metres.length).toBeCloseTo(mm(size.length), 6);
    expect(metres.width).toBeCloseTo(mm(size.width), 6);
    expect(metres.height).toBeCloseTo(mm(size.height), 6);
    expect(metres.width).toBeCloseTo(mm(bottomBoard.width + landingBoard.depth), 6);
    expect(metres.length).toBeCloseTo(mm(roof.length), 6);
    expect(metres.height).toBeCloseTo(
      mm(
        bottomBoard.runnerHeight +
          bottomBoard.height +
          broodBox.wallHeight +
          queenExcluder.thickness +
          superBox.wallHeight +
          innerCover.height +
          roof.height -
          roofFrameOffset(roof, innerCover),
      ),
      6,
    );
    expect(centre.y).toBeCloseTo(metres.height / 2, 6);
  });
});
