import type { Material } from 'three';

/** `userData` flag of a material the High tier's GTAO must not darken. */
const SKIP_SCREEN_SPACE_AO = 'skipScreenSpaceAO';

/**
 * Keeps a material out of the High tier's screen-space ambient occlusion.
 *
 * GTAO samples a radius sized for the hive's crevices (centimetres). Comb cells
 * are a few millimetres across and 12 mm deep, so at that radius every cell
 * reads as fully occluded and the comb turns almost black. The cells' own
 * geometry and the shadow maps already shade them, as on the other tiers.
 */
export function skipScreenSpaceAO(material: Material): void {
  material.userData[SKIP_SCREEN_SPACE_AO] = true;
}

/** Whether GTAO should leave this material's indirect light untouched. */
export function skipsScreenSpaceAO(material: Material): boolean {
  return material.transparent || material.userData[SKIP_SCREEN_SPACE_AO] === true;
}
