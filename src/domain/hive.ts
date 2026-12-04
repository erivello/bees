import {
  boxExternalSize,
  broodFrameCentres,
  dimensions,
  frameBottomInBox,
  millimetresToMetres,
  roofFrameHeight,
  roofFrameOffset,
  superFrameCentres,
  type HiveDimensions,
  type Point3,
  type Size3,
} from './dimensions';

/** Positions of every hive component relative to the bottom board, in metres. */
export interface HiveLayout {
  bottomBoard: Point3;
  tray: Point3;
  broodBox: Point3;
  landingBoard: Point3;
  entranceReducer: Point3;
  frames: Point3[];
  queenExcluder: Point3;
  superBox: Point3;
  superFrames: Point3[];
  innerCover: Point3;
  roof: Point3;
}

/** Overall footprint of the closed hive, in millimetres. */
export function hiveExternalSize(dimensionsInUse: HiveDimensions = dimensions): Size3 {
  const {
    bottomBoard,
    landingBoard,
    entranceReducer,
    broodBox,
    superBox,
    queenExcluder,
    innerCover,
    roof,
  } = dimensionsInUse;
  const brood = boxExternalSize(broodBox);
  const sup = boxExternalSize(superBox);

  return {
    length: Math.max(
      bottomBoard.length,
      brood.length,
      sup.length,
      landingBoard.length,
      entranceReducer.width,
      queenExcluder.length,
      innerCover.length,
      roof.length,
    ),
    width: Math.max(
      bottomBoard.width + landingBoard.depth,
      brood.width,
      sup.width,
      queenExcluder.width,
      innerCover.width,
      roof.width,
    ),
    height:
      bottomBoard.runnerHeight +
      bottomBoard.height +
      broodBox.wallHeight +
      queenExcluder.thickness +
      superBox.wallHeight +
      innerCover.height +
      roof.sheetThickness +
      roofFrameHeight(roof, innerCover),
  };
}

/** Overall footprint of the closed hive, in metres. */
export function hiveExternalSizeMetres(dimensionsInUse: HiveDimensions = dimensions): Size3 {
  const size = hiveExternalSize(dimensionsInUse);
  return {
    length: millimetresToMetres(size.length),
    width: millimetresToMetres(size.width),
    height: millimetresToMetres(size.height),
  };
}

/** Where the hive sits in the scene: centred on its full footprint, in metres. */
export function hiveCentreMetres(dimensionsInUse: HiveDimensions = dimensions): Point3 {
  const { bottomBoard, landingBoard } = dimensionsInUse;
  const size = hiveExternalSizeMetres(dimensionsInUse);
  const back = -bottomBoard.width / 2;
  const front = bottomBoard.width / 2 + landingBoard.depth;

  return {
    x: 0,
    y: size.height / 2,
    z: millimetresToMetres((back + front) / 2),
  };
}

/**
 * Places every modelled component relative to the bottom board.
 *
 * Each model is centred on X/Z with its own base at Y = 0. The bottom board
 * stands on its two runners, which raise it off the ground by their height
 * (they hang below its base in its model), the tray slides inside it, and the brood box sits on
 * top of the bottom board. Frames hang cold-way: their top bars run front to
 * back and they line up side by side across the width, with their lugs resting
 * on rebates in the front and back walls. Above the brood box stack the queen
 * excluder, the super with its frames and the tray inner cover, all flush with
 * the outer box footprint. The roof's wooden frame rests on the inner cover and
 * its metal skirts reach down to the top of the super. The reducer fills
 * the entrance gap in the front rim, with the landing board right in front of
 * it.
 */
export function hiveLayout(dimensionsInUse: HiveDimensions = dimensions): HiveLayout {
  const {
    bottomBoard,
    landingBoard,
    entranceReducer,
    broodBox,
    superBox,
    queenExcluder,
    innerCover,
    roof,
    frameRest,
  } = dimensionsInUse;
  // Everything stands on the bottom board runners.
  const base = bottomBoard.runnerHeight;
  const bottomBoardHeight = base + bottomBoard.height;
  const halfBottomBoardWidth = bottomBoard.width / 2;

  const broodBoxTop = bottomBoardHeight + broodBox.wallHeight;
  const queenExcluderTop = broodBoxTop + queenExcluder.thickness;
  const superBoxTop = queenExcluderTop + superBox.wallHeight;
  const innerCoverTop = superBoxTop + innerCover.height;
  const roofBottom = innerCoverTop - roofFrameOffset(roof, innerCover);

  return {
    bottomBoard: { x: 0, y: millimetresToMetres(base), z: 0 },
    tray: { x: 0, y: millimetresToMetres(base), z: 0 },
    broodBox: { x: 0, y: millimetresToMetres(bottomBoardHeight), z: 0 },
    landingBoard: {
      x: 0,
      y: millimetresToMetres(bottomBoardHeight - entranceReducer.height - landingBoard.thickness),
      z: millimetresToMetres(halfBottomBoardWidth + landingBoard.depth / 2),
    },
    entranceReducer: {
      x: 0,
      y: millimetresToMetres(bottomBoardHeight - entranceReducer.height),
      z: millimetresToMetres(halfBottomBoardWidth - entranceReducer.thickness / 2),
    },
    frames: broodFrameCentres(broodBox).map((centre) => ({
      x: millimetresToMetres(centre),
      y: millimetresToMetres(bottomBoardHeight + frameBottomInBox(broodBox, frameRest)),
      z: 0,
    })),
    queenExcluder: { x: 0, y: millimetresToMetres(broodBoxTop), z: 0 },
    superBox: { x: 0, y: millimetresToMetres(queenExcluderTop), z: 0 },
    superFrames: superFrameCentres(superBox).map((centre) => ({
      x: millimetresToMetres(centre),
      y: millimetresToMetres(queenExcluderTop + frameBottomInBox(superBox, frameRest)),
      z: 0,
    })),
    innerCover: { x: 0, y: millimetresToMetres(superBoxTop), z: 0 },
    roof: { x: 0, y: millimetresToMetres(roofBottom), z: 0 },
  };
}
