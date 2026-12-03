import { describe, expect, it } from 'vitest';
import rawDimensions from '../../shared/dimensions.json';
import {
  boxExternalSizeMetres,
  broodBoxExternalSize,
  broodBoxExternalSizeMetres,
  broodFrameCentres,
  broodFramesFit,
  broodFramesSpan,
  broodFramesTopBarsFit,
  dimensions,
  framesFit,
  framesSpan,
  framesTopBarsFit,
  millimetresToMetres,
  parseDimensions,
  queenExcluderBarCentres,
  superFrameCentres,
} from './dimensions';

describe('dimensions.json', () => {
  it('loads the brood box measurements from the shared file', () => {
    expect(dimensions.units).toBe('millimetres');
    expect(dimensions.broodBox.internalLength).toBeGreaterThan(0);
    expect(dimensions.broodBox.internalWidth).toBeGreaterThan(0);
    expect(dimensions.broodBox.wallHeight).toBeGreaterThan(0);
    expect(dimensions.broodBox.frameCount).toBe(10);
  });

  it('loads the bottom-of-the-hive measurements from the shared file', () => {
    expect(dimensions.broodFrame.topBarThickness).toBeGreaterThan(0);
    expect(dimensions.bottomBoard.length).toBeGreaterThan(0);
    expect(dimensions.bottomBoard.trayLength).toBeGreaterThan(0);
    expect(dimensions.landingBoard.depth).toBeGreaterThan(0);
    expect(dimensions.entranceReducer.openingWidth).toBeGreaterThan(0);
  });

  it('fits ten brood frames at the configured frame spacing', () => {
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
      length: box.internalLength + 2 * box.wallThickness,
      width: box.internalWidth + 2 * box.wallThickness,
      height: box.wallHeight,
    });
  });

  it('keeps the tray inside the bottom board rims', () => {
    const board = dimensions.bottomBoard;
    expect(board.trayLength).toBeLessThanOrEqual(board.length - 2 * board.rimWidth);
    expect(board.trayWidth).toBeLessThanOrEqual(board.width - 2 * board.rimWidth);
    expect(board.trayHeight).toBeLessThan(board.height);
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

  it('keeps the entrance opening inside the reducer', () => {
    expect(dimensions.entranceReducer.openingWidth).toBeLessThan(dimensions.entranceReducer.width);
  });

  it('loads the top-of-the-hive measurements from the shared file', () => {
    expect(dimensions.queenExcluder.length).toBeGreaterThan(0);
    expect(dimensions.queenExcluder.barCount).toBeGreaterThan(0);
    expect(dimensions.superBox.frameCount).toBe(10);
    expect(dimensions.superFrame.topBarThickness).toBeGreaterThan(0);
    expect(dimensions.innerCover.holeSize).toBeGreaterThan(0);
    expect(dimensions.roof.length).toBeGreaterThan(0);
  });

  it('fits ten super frames at the configured frame spacing', () => {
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

  it('spaces the queen excluder bars evenly without touching', () => {
    const excluder = dimensions.queenExcluder;
    const centres = queenExcluderBarCentres(excluder);
    const usableWidth = excluder.width - 2 * excluder.rimWidth;
    const spacing = usableWidth / excluder.barCount;

    expect(centres).toHaveLength(excluder.barCount);
    expect(excluder.barWidth).toBeLessThan(spacing);
    for (let index = 1; index < centres.length; index += 1) {
      const previous = centres[index - 1] ?? 0;
      const current = centres[index] ?? 0;
      expect(current - previous).toBeCloseTo(spacing);
    }
  });

  it('loads the inspection measurements from the shared file', () => {
    expect(dimensions.inspection.restClearance).toBeGreaterThan(0);
    expect(dimensions.inspection.restSpacing).toBeGreaterThan(0);
    expect(dimensions.inspection.liftHeight).toBeGreaterThan(0);
  });

  it('keeps the inner cover hole inside the board and the roof over the boxes', () => {
    const { innerCover, roof, superBox } = dimensions;
    const superExternal = boxExternalSizeMetres(superBox);

    expect(innerCover.holeSize).toBeLessThan(innerCover.length);
    expect(innerCover.holeSize).toBeLessThan(innerCover.width);
    expect(millimetresToMetres(roof.length)).toBeGreaterThan(superExternal.length);
    expect(millimetresToMetres(roof.width)).toBeGreaterThan(superExternal.width);
    expect(roof.sheetThickness).toBeLessThan(roof.height);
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
    expect(() => {
      const missing = { ...rawDimensions } as Record<string, unknown>;
      delete missing.landingBoard;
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
        inspection: { ...rawDimensions.inspection, liftHeight: 0 },
      }),
    ).toThrow();
  });
});
