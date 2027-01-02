import { describe, expect, it } from 'vitest';
import rawDimensions from '../../shared/dimensions.json';
import {
  boxExternalSize,
  boxExternalSizeMetres,
  broodBoxExternalSize,
  broodBoxExternalSizeMetres,
  broodFrameCentres,
  broodFramesFit,
  broodFramesSpan,
  broodFramesTopBarsFit,
  dimensions,
  entranceCanopyDrop,
  entranceCanopyWidth,
  frameBottomInBox,
  frameTopInBox,
  framesFit,
  framesSpan,
  framesTopBarsFit,
  millimetresToMetres,
  parseDimensions,
  queenExcluderStrapCentres,
  queenExcluderWireCentres,
  rebateShelfInBox,
  roofFrameHeight,
  roofFrameOffset,
  superFrameCentres,
  beeLength,
} from './dimensions';

describe('dimensions.json', () => {
  it('loads the brood box measurements from the shared file', () => {
    expect(dimensions.units).toBe('millimetres');
    expect(dimensions.broodBox.internalWidth).toBeGreaterThan(0);
    expect(dimensions.broodBox.internalDepth).toBeGreaterThan(0);
    expect(dimensions.broodBox.wallHeight).toBeGreaterThan(0);
    expect(dimensions.broodBox.frameCount).toBe(10);
  });

  it('loads the bottom-of-the-hive measurements from the shared file', () => {
    expect(dimensions.broodFrame.topBarThickness).toBeGreaterThan(0);
    expect(dimensions.bottomBoard.length).toBeGreaterThan(0);
    expect(dimensions.bottomBoard.trayLength).toBeGreaterThan(0);
    expect(dimensions.landingBoard.depth).toBeGreaterThan(0);
    expect(dimensions.entranceReducer.slotWidth).toBeGreaterThan(0);
    expect(dimensions.entranceReducer.slotCount).toBeGreaterThan(0);
    expect(dimensions.entranceCanopy.projection).toBeGreaterThan(0);
  });

  it('matches the 10-frame Pitarresi external sizes', () => {
    const { broodBox, superBox, bottomBoard, landingBoard, innerCover, queenExcluder, roof } =
      dimensions;

    expect(boxExternalSize(broodBox)).toEqual({ length: 435, width: 500, height: 345 });
    expect(boxExternalSize(superBox)).toEqual({ length: 435, width: 500, height: 173 });
    expect(bottomBoard.length).toBe(435);
    expect(bottomBoard.width + landingBoard.depth).toBe(580);
    expect(bottomBoard.height).toBe(50);
    expect(innerCover).toMatchObject({ length: 435, width: 500 });
    expect(queenExcluder).toMatchObject({ length: 435, width: 500 });
    expect(roof).toMatchObject({ length: 485, width: 550 });
  });

  it('keeps the 25 mm walls consistent with the internal and external sizes', () => {
    for (const box of [dimensions.broodBox, dimensions.superBox]) {
      expect(box.wallThickness).toBe(25);
      const external = boxExternalSize(box);
      expect(external.length).toBe(box.internalWidth + 2 * box.wallThickness);
      expect(external.width).toBe(box.internalDepth + 2 * box.wallThickness);
    }
  });

  it('overhangs the roof 25 mm per side over the boxes', () => {
    const external = boxExternalSize(dimensions.superBox);

    expect(dimensions.roof.length).toBe(external.length + 50);
    expect(dimensions.roof.width).toBe(external.width + 50);
  });

  it('fits ten brood frames cold-way across the box width', () => {
    const box = dimensions.broodBox;
    expect(broodFramesSpan(box)).toBe(box.frameCount * box.frameSpacing);
    expect(broodFramesFit(box)).toBe(true);
    expect(broodFramesTopBarsFit(box)).toBe(true);
  });

  it('spaces the brood frames evenly across the box', () => {
    const box = dimensions.broodBox;
    const centres = broodFrameCentres(box);

    expect(centres).toHaveLength(box.frameCount);
    for (let index = 1; index < centres.length; index += 1) {
      const previous = centres[index - 1] ?? 0;
      const current = centres[index] ?? 0;
      expect(current - previous).toBeCloseTo(box.frameSpacing);
    }
  });

  it('derives the external size of the open brood box', () => {
    const box = dimensions.broodBox;
    expect(broodBoxExternalSize(box)).toEqual({
      length: box.internalWidth + 2 * box.wallThickness,
      width: box.internalDepth + 2 * box.wallThickness,
      height: box.wallHeight,
    });
  });

  it('uses the documented frame sections and lugs', () => {
    for (const frame of [dimensions.broodFrame, dimensions.superFrame]) {
      expect(frame.topBarThickness).toBe(20);
      expect(frame.topBarDepth).toBe(25);
      expect(frame.lugLength).toBe(17.5);
      expect(frame.lugThickness).toBe(10);
      expect(frame.sideBarThickness).toBe(10);
      expect(frame.sideBarDepth).toBe(25);
      expect(frame.bottomBarThickness).toBe(16);
      expect(frame.bottomBarDepth).toBe(25);
      expect(frame.foundationGrooveWidth).toBeGreaterThan(0);
      expect(frame.foundationGrooveDepth).toBeGreaterThan(0);
    }

    const boxes = [
      [dimensions.broodBox, dimensions.broodFrame],
      [dimensions.superBox, dimensions.superFrame],
    ] as const;

    for (const [box, frame] of boxes) {
      expect(box.topBarLength).toBe(box.frameWidth + 2 * frame.lugLength);
      expect(box.topBarLength).toBe(box.internalDepth + 2 * dimensions.frameRest.rebateDepth);
    }
  });

  it('hangs the frames on the rebates with bee space above the top bars', () => {
    const { frameRest, broodBox, broodFrame, superBox, superFrame } = dimensions;

    for (const [box, frame] of [
      [broodBox, broodFrame],
      [superBox, superFrame],
    ] as const) {
      const top = frameTopInBox(box, frameRest);
      const bottom = frameBottomInBox(box, frameRest);
      const shelf = rebateShelfInBox(box, frame, frameRest);

      expect(frameRest.beeSpace).toBeGreaterThanOrEqual(8);
      expect(box.wallHeight - top).toBe(frameRest.beeSpace);
      expect(top - bottom).toBeCloseTo(box.frameHeight);
      expect(top - shelf).toBe(frame.lugThickness);
      expect(bottom).toBeGreaterThan(0);
    }

    expect(frameBottomInBox(broodBox, frameRest)).toBeGreaterThanOrEqual(frameRest.beeSpace);

    // The 173 mm super cannot hold a 160 mm frame plus bee space on both
    // sides: the gap below its bottom bars is measured to the frames below,
    // through the queen excluder (SPEC §12).
    expect(superBox.frameHeight + 2 * frameRest.beeSpace).toBeGreaterThan(superBox.wallHeight);
    expect(broodBox.frameHeight + 2 * frameRest.beeSpace).toBeLessThanOrEqual(broodBox.wallHeight);
  });

  it('keeps the tray inside the bottom board rims', () => {
    const board = dimensions.bottomBoard;
    expect(board.trayLength).toBeLessThanOrEqual(board.length - 2 * board.rimWidth);
    expect(board.trayWidth).toBeLessThanOrEqual(board.width - 2 * board.rimWidth);
    expect(board.trayHeight).toBeLessThan(board.height);
  });

  it('folds the tray from a sheet with rims that add up to its height', () => {
    const board = dimensions.bottomBoard;

    expect(board.traySheetThickness).toBeGreaterThan(0);
    expect(board.traySheetThickness).toBeLessThan(board.trayHeight);
    expect(board.trayRimHeight).toBeGreaterThan(0);
    expect(board.traySheetThickness + board.trayRimHeight).toBeCloseTo(board.trayHeight);
  });

  it('keeps the screen and tray below the entrance floor', () => {
    const board = dimensions.bottomBoard;
    const entranceFloor = board.height - dimensions.entranceReducer.height;

    expect(entranceFloor).toBeGreaterThan(0);
    expect(board.screenThickness).toBeLessThanOrEqual(entranceFloor);
    expect(board.trayHeight + board.screenThickness).toBeLessThanOrEqual(entranceFloor);
  });

  it('slides the tray fully clear of the bottom board', () => {
    const board = dimensions.bottomBoard;

    expect(board.traySlideDistance).toBeGreaterThan(0);
    expect(board.traySlideDistance).toBeGreaterThanOrEqual(board.width / 2 + board.trayWidth / 2);
  });

  it('keeps the comb slots inside the reducer and the reducer inside the box', () => {
    const reducer = dimensions.entranceReducer;
    const slotsWidth = reducer.slotCount * reducer.slotWidth;

    expect(slotsWidth).toBeLessThan(reducer.width);
    expect(reducer.slotHeight).toBeLessThan(reducer.height);
    expect(reducer.width).toBeLessThanOrEqual(dimensions.bottomBoard.length);
  });

  it('loads the entrance canopy measurements from the shared file', () => {
    const canopy = dimensions.entranceCanopy;

    expect(entranceCanopyWidth(canopy, dimensions.broodBox)).toBe(
      boxExternalSize(dimensions.broodBox).length + 2 * canopy.sheetThickness,
    );
    expect(canopy.projection).toBeGreaterThan(0);
    expect(canopy.slopeDegrees).toBeGreaterThan(0);
    expect(canopy.slopeDegrees).toBeLessThan(90);
    expect(canopy.sheetThickness).toBeGreaterThan(0);
    expect(canopy.backFlangeHeight).toBeGreaterThan(0);
    expect(canopy.frontLipHeight).toBeGreaterThan(0);
    expect(canopy.sideFlangeHeight).toBeGreaterThan(0);
    // The porch side panels sit under the canopy, inside the box width.
    expect(canopy.sidePanelDepth).toBeLessThanOrEqual(canopy.projection);
    expect(2 * canopy.sidePanelThickness).toBeLessThan(boxExternalSize(dimensions.broodBox).length);
    // The landing board fits between the porch side panels, flush at the front.
    expect(dimensions.landingBoard.length).toBeLessThanOrEqual(
      boxExternalSize(dimensions.broodBox).length - 2 * canopy.sidePanelThickness,
    );
    expect(canopy.sidePanelDepth).toBe(dimensions.landingBoard.depth);
    expect(canopy.battenHeight).toBeGreaterThan(0);
    expect(canopy.battenDepth).toBeLessThan(canopy.projection);
    // Fixed high on the front wall: the flange stays below the corner clips
    // and the drip edge stays above the box bottom.
    expect(canopy.mountHeight + canopy.sheetThickness + canopy.backFlangeHeight).toBeLessThan(
      dimensions.broodBox.wallHeight - dimensions.hardware.cornerClipHeight,
    );
    expect(canopy.mountHeight - entranceCanopyDrop(canopy) - canopy.frontLipHeight).toBeGreaterThan(
      0,
    );
  });

  it('loads the top-of-the-hive measurements from the shared file', () => {
    expect(dimensions.queenExcluder.length).toBeGreaterThan(0);
    expect(dimensions.queenExcluder.wireDiameter).toBeGreaterThan(0);
    expect(dimensions.queenExcluder.wirePitch).toBeGreaterThan(0);
    expect(dimensions.queenExcluder.strapCount).toBe(7);
    expect(dimensions.superBox.frameCount).toBe(9);
    expect(dimensions.superFrame.topBarThickness).toBeGreaterThan(0);
    expect(dimensions.innerCover.holeDiameter).toBeGreaterThan(0);
    expect(dimensions.innerCover.height).toBeGreaterThan(0);
    expect(dimensions.roof.length).toBeGreaterThan(0);
  });

  it('fits nine super frames cold-way at the configured spacing', () => {
    const superBox = dimensions.superBox;
    const centres = superFrameCentres(superBox);

    expect(centres).toHaveLength(superBox.frameCount);
    expect(framesSpan(superBox)).toBe(superBox.frameCount * superBox.frameSpacing);
    expect(framesFit(superBox)).toBe(true);
    expect(framesTopBarsFit(superBox)).toBe(true);
    for (let index = 1; index < centres.length; index += 1) {
      const previous = centres[index - 1] ?? 0;
      const current = centres[index] ?? 0;
      expect(current - previous).toBeCloseTo(superBox.frameSpacing);
    }
  });

  it('spaces the queen excluder wires on the pitch and keeps them on the board', () => {
    const excluder = dimensions.queenExcluder;
    const centres = queenExcluderWireCentres(excluder);
    const expectedCount =
      Math.floor((excluder.length - excluder.wireDiameter) / excluder.wirePitch) + 1;

    expect(centres).toHaveLength(expectedCount);
    expect(excluder.wirePitch).toBeGreaterThan(excluder.wireDiameter);
    for (let index = 1; index < centres.length; index += 1) {
      const previous = centres[index - 1] ?? 0;
      const current = centres[index] ?? 0;
      expect(current - previous).toBeCloseTo(excluder.wirePitch);
    }

    const halfLength = excluder.length / 2;
    expect(Math.min(...centres) - excluder.wireDiameter / 2).toBeGreaterThanOrEqual(-halfLength);
    expect(Math.max(...centres) + excluder.wireDiameter / 2).toBeLessThanOrEqual(halfLength);
  });

  it('spaces the seven cross straps evenly, one on each edge of the width', () => {
    const excluder = dimensions.queenExcluder;
    const centres = queenExcluderStrapCentres(excluder);
    const spacing = (excluder.width - excluder.strapWidth) / (excluder.strapCount - 1);

    expect(centres).toHaveLength(excluder.strapCount);
    expect(excluder.strapWidth).toBeLessThan(excluder.width);
    for (let index = 1; index < centres.length; index += 1) {
      const previous = centres[index - 1] ?? 0;
      const current = centres[index] ?? 0;
      expect(current - previous).toBeCloseTo(spacing);
    }

    const halfWidth = excluder.width / 2;
    expect(Math.abs(centres[0] ?? 0) + excluder.strapWidth / 2).toBeCloseTo(halfWidth);
    expect(Math.abs(centres[centres.length - 1] ?? 0) + excluder.strapWidth / 2).toBeCloseTo(
      halfWidth,
    );
  });

  it('makes the excluder thickness the wire diameter plus the strap thickness', () => {
    const excluder = dimensions.queenExcluder;

    expect(excluder.thickness).toBeCloseTo(excluder.wireDiameter + excluder.strapThickness);
  });

  it('loads the inspection measurements from the shared file', () => {
    expect(dimensions.inspection.restClearance).toBeGreaterThan(0);
    expect(dimensions.inspection.restSpacing).toBeGreaterThan(0);
    expect(dimensions.inspection.liftHeight).toBeGreaterThan(0);
    expect(dimensions.inspection.frameLiftHeight).toBeGreaterThan(0);
    expect(dimensions.inspection.closeUpDistance).toBeGreaterThan(0);
  });

  it('lifts a brood frame clear of the rim by half its diagonal (R8)', () => {
    const { broodBox, frameRest, inspection } = dimensions;
    const halfDiagonal = Math.hypot(broodBox.frameHeight, broodBox.topBarLength) / 2;
    const frameCentreInBox = frameBottomInBox(broodBox, frameRest) + broodBox.frameHeight / 2;
    const liftedCentre = frameCentreInBox + inspection.frameLiftHeight;

    expect(liftedCentre - halfDiagonal).toBeGreaterThanOrEqual(broodBox.wallHeight);
  });

  it('gives the worker bee the proportions of a real Apis mellifera (R2)', () => {
    const bee = dimensions.workerBee;
    const length = beeLength(bee);

    expect(length).toBeGreaterThanOrEqual(12);
    expect(length).toBeLessThanOrEqual(13);
    expect(bee.abdomenLength / length).toBeCloseTo(0.5, 1);
    // The abdomen is the widest part, then the thorax, then the head.
    expect(bee.thoraxWidth).toBeLessThan(bee.abdomenWidth);
    expect(bee.headWidth).toBeLessThan(bee.thoraxWidth);
    // The folded fore wing covers the hind wing.
    expect(bee.hindWingLength).toBeLessThan(bee.foreWingLength);
  });

  it('gives the drone a bigger, stouter body than the worker (SPEC §5.1)', () => {
    const { droneBee, workerBee } = dimensions;
    const length = beeLength(droneBee);

    expect(length).toBeGreaterThanOrEqual(15);
    expect(length).toBeLessThanOrEqual(17);
    expect(droneBee.thoraxWidth).toBeGreaterThan(workerBee.thoraxWidth);
    expect(droneBee.abdomenWidth).toBeGreaterThan(workerBee.abdomenWidth);
    // Its huge eyes make the head much wider.
    expect(droneBee.headWidth).toBeGreaterThan(workerBee.headWidth * 1.3);
    expect(droneBee.hindWingLength).toBeLessThan(droneBee.foreWingLength);
  });

  it('gives the queen a long body on a thorax barely wider than a worker (SPEC §5.1)', () => {
    const { queenBee, workerBee } = dimensions;
    const length = beeLength(queenBee);

    expect(length).toBeGreaterThanOrEqual(18);
    expect(length).toBeLessThanOrEqual(20);
    expect(queenBee.thoraxWidth).toBeGreaterThan(workerBee.thoraxWidth);
    expect(queenBee.thoraxWidth).toBeLessThan(workerBee.thoraxWidth * 1.2);
    expect(queenBee.abdomenLength).toBeGreaterThan(length / 2);
    expect(queenBee.markDiameter).toBeGreaterThanOrEqual(2);
    expect(queenBee.markDiameter).toBeLessThanOrEqual(3);
  });

  it('loads the comb cell measurements from the shared file', () => {
    expect(dimensions.comb.cellSize).toBeCloseTo(5.4);
    expect(dimensions.comb.droneCellSize).toBeCloseTo(6.4);
    expect(dimensions.comb.droneCellSize).toBeGreaterThan(dimensions.comb.cellSize);
    expect(dimensions.comb.cellDepth).toBeGreaterThan(0);
    expect(dimensions.comb.wallThickness).toBeGreaterThan(0);
    expect(dimensions.comb.wallThickness).toBeLessThan(dimensions.comb.cellSize);
    expect(dimensions.comb.midribThickness).toBeGreaterThan(0);
    expect(dimensions.comb.margin).toBeGreaterThan(0);
    expect(dimensions.comb.cappingHeight).toBeGreaterThan(0);
    expect(dimensions.comb.droneCappingHeight).toBeGreaterThan(dimensions.comb.cappingHeight);
    expect(dimensions.comb.queenCupWidth).toBeGreaterThan(dimensions.comb.cellSize);
    expect(dimensions.comb.queenCupDepth).toBeGreaterThan(0);
    expect(dimensions.comb.foundationExtent).toBeGreaterThan(0);
    expect(dimensions.comb.foundationExtent).toBeLessThan(1);
  });

  it('keeps the inner cover feeder hole inside the tray board and the roof over the boxes', () => {
    const { innerCover, roof, superBox } = dimensions;
    const superExternal = boxExternalSizeMetres(superBox);

    expect(innerCover.holeDiameter).toBeLessThan(innerCover.length);
    expect(innerCover.holeDiameter).toBeLessThan(innerCover.width);
    expect(innerCover.holeDiameter).toBeLessThan(innerCover.length - 2 * innerCover.rimWidth);
    expect(innerCover.boardThickness).toBeLessThan(innerCover.height);
    expect(innerCover.rimWidth * 2).toBeLessThan(innerCover.length);
    expect(millimetresToMetres(roof.length)).toBeGreaterThan(superExternal.length);
    expect(millimetresToMetres(roof.width)).toBeGreaterThan(superExternal.width);
    expect(roof.sheetThickness).toBeLessThan(roof.height);
  });

  it('makes the roof sheet reach down over the 75 mm inner cover to the super top', () => {
    const { roof, innerCover } = dimensions;
    const frameHeight = roofFrameHeight(roof, innerCover);
    const frameOffset = roofFrameOffset(roof, innerCover);

    expect(innerCover.height).toBe(75);
    expect(frameHeight).toBeGreaterThan(0);
    expect(frameOffset).toBe(innerCover.height);
    expect(frameHeight + frameOffset + roof.sheetThickness).toBe(roof.height);
  });

  it('keeps the roof hem and corner folds within the sheet', () => {
    const { roof } = dimensions;
    const skirtHeight = roof.height - roof.sheetThickness;

    expect(roof.hemHeight).toBeGreaterThan(0);
    expect(roof.hemHeight).toBeLessThan(skirtHeight);
    expect(roof.hemDepth).toBeGreaterThan(0);
    expect(roof.hemDepth).toBeLessThan(roof.width / 2);
    expect(roof.cornerFoldWidth).toBeGreaterThan(roof.sheetThickness);
    expect(roof.cornerFoldWidth * 2).toBeLessThan(roof.length);
    expect(roof.frameWidth * 2).toBeLessThan(roof.length);
  });

  it('fits the handles, hand-holds and corner clips on the boxes', () => {
    const { hardware, broodBox, superBox, broodFrame, superFrame, bottomBoard } = dimensions;
    const broodShelf = rebateShelfInBox(broodBox, broodFrame);
    const superShelf = rebateShelfInBox(superBox, superFrame);

    expect(hardware.handleWidth).toBeLessThan(broodBox.internalDepth);
    expect(hardware.handleHeight).toBeLessThan(broodShelf);
    expect(hardware.handleThickness).toBeLessThan(broodBox.wallThickness);
    expect(hardware.handleArmWidth * 2).toBeLessThan(hardware.handleWidth);
    expect(hardware.handleGripHeight).toBeLessThan(hardware.handleHeight);

    expect(hardware.handholdWidth).toBeLessThan(superBox.internalDepth);
    expect(hardware.handholdHeight).toBeLessThan(superShelf);
    expect(hardware.handholdDepth).toBeLessThan(superBox.wallThickness);
    expect(hardware.handholdLinerThickness).toBeLessThan(hardware.handholdDepth);

    expect(hardware.cornerClipWidth * 2).toBeLessThan(bottomBoard.length);
    expect(hardware.cornerClipWidth * 2).toBeLessThan(bottomBoard.width);
    expect(hardware.cornerClipHeight).toBeLessThanOrEqual(bottomBoard.height);
    expect(hardware.cornerClipHeight).toBeLessThan(broodBox.wallHeight);
    expect(hardware.cornerClipHeight).toBeLessThan(superBox.wallHeight);
    expect(hardware.cornerClipThickness).toBeLessThan(broodBox.wallThickness);
    expect(hardware.cornerClipProud).toBeLessThan(hardware.cornerClipThickness);
  });

  it('keeps the bottom-board clips clear of the entrance and the tray slot', () => {
    const { hardware, bottomBoard, entranceReducer } = dimensions;
    const clipInnerEdge = bottomBoard.length / 2 - hardware.bottomBoardCornerClipWidth;
    const entranceHalfWidth = entranceReducer.width / 2;
    const traySlotHalfWidth = bottomBoard.trayLength / 2;

    expect(hardware.bottomBoardCornerClipWidth).toBeLessThan(hardware.cornerClipWidth);
    expect(clipInnerEdge).toBeGreaterThan(entranceHalfWidth);
    expect(clipInnerEdge).toBeGreaterThan(traySlotHalfWidth);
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
        ...rawDimensions,
        broodBox: { ...rawDimensions.broodBox, frameCount: 10.5 },
      }),
    ).toThrow();
    expect(() =>
      parseDimensions({
        ...rawDimensions,
        bottomBoard: { ...rawDimensions.bottomBoard, trayLength: 0 },
      }),
    ).toThrow();
    expect(() =>
      parseDimensions({
        ...rawDimensions,
        bottomBoard: { ...rawDimensions.bottomBoard, traySheetThickness: 0 },
      }),
    ).toThrow();
    expect(() => {
      const missing = { ...rawDimensions } as Record<string, unknown>;
      delete missing.frameRest;
      return parseDimensions(missing);
    }).toThrow();
    expect(() => {
      const missing = { ...rawDimensions } as Record<string, unknown>;
      delete missing.landingBoard;
      return parseDimensions(missing);
    }).toThrow();
    expect(() => {
      const missing = { ...rawDimensions } as Record<string, unknown>;
      delete missing.entranceCanopy;
      return parseDimensions(missing);
    }).toThrow();
    expect(() => {
      const missing = { ...rawDimensions } as Record<string, unknown>;
      delete missing.roof;
      return parseDimensions(missing);
    }).toThrow();
    expect(() =>
      parseDimensions({
        ...rawDimensions,
        entranceReducer: { ...rawDimensions.entranceReducer, slotCount: 1.5 },
      }),
    ).toThrow();
    expect(() => {
      const missing = { ...rawDimensions } as Record<string, unknown>;
      delete missing.hardware;
      return parseDimensions(missing);
    }).toThrow();
    expect(() =>
      parseDimensions({
        ...rawDimensions,
        innerCover: { ...rawDimensions.innerCover, holeDiameter: 0 },
      }),
    ).toThrow();
    expect(() =>
      parseDimensions({
        ...rawDimensions,
        inspection: { ...rawDimensions.inspection, liftHeight: 0 },
      }),
    ).toThrow();
  });
});
