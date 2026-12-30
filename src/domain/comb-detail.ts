/**
 * Level of detail for the contents inside the comb cells (SPEC §12.1, R6).
 * The cell walls and floors, which give the cells their 3D depth, are built on
 * every tier; only the small shapes inside the cells and the raised cappings
 * get coarser as the tier drops, so the held frame keeps real 3D cells even at
 * Minimum on the WebGL 2 fallback. This module stays pure and Three.js-free.
 */

import { qualitySettings, type QualityTier } from './quality';

/** How much geometry the cell contents and cappings get at a tier. */
export interface CombContentDetail {
  /** Horizontal rings of the egg ellipsoid. */
  readonly eggRings: number;
  /** Segments around the egg ellipsoid. */
  readonly eggSegments: number;
  /** Spheres that make up a young larva. */
  readonly youngLarvaSpheres: number;
  /** Spheres that make up a mature larva. */
  readonly matureLarvaSpheres: number;
  /** Horizontal rings of each larva sphere; one ring alone collapses into a line. */
  readonly larvaRings: number;
  /** Segments around each larva sphere. */
  readonly larvaSegments: number;
  /** Levels of the rounded drone-brood cap. */
  readonly droneCapLevels: number;
  /** Levels of the queen cup standing proud of the comb face. */
  readonly queenCupLevels: number;
}

/** Full detail: the shapes the held frame has always shown (High, Medium). */
const FULL_DETAIL: CombContentDetail = {
  eggRings: 3,
  eggSegments: 8,
  youngLarvaSpheres: 4,
  matureLarvaSpheres: 6,
  larvaRings: 2,
  larvaSegments: 6,
  droneCapLevels: 3,
  queenCupLevels: 4,
};

/** Reduced detail for Low: the same shapes with fewer rings and segments. */
const REDUCED_DETAIL: CombContentDetail = {
  eggRings: 2,
  eggSegments: 6,
  youngLarvaSpheres: 3,
  matureLarvaSpheres: 4,
  larvaRings: 2,
  larvaSegments: 5,
  droneCapLevels: 2,
  queenCupLevels: 3,
};

/** Minimal detail for Minimum: still 3D, just coarse enough to read at 30 FPS. */
const MINIMAL_DETAIL: CombContentDetail = {
  eggRings: 2,
  eggSegments: 5,
  youngLarvaSpheres: 2,
  matureLarvaSpheres: 3,
  larvaRings: 2,
  larvaSegments: 4,
  droneCapLevels: 2,
  queenCupLevels: 2,
};

/** Maps the tier's `combContentDetail` setting to concrete geometry counts. */
export function combContentDetail(tier: QualityTier): CombContentDetail {
  switch (qualitySettings(tier).combContentDetail) {
    case 'full':
      return FULL_DETAIL;
    case 'reduced':
      return REDUCED_DETAIL;
    case 'minimal':
      return MINIMAL_DETAIL;
  }
}
