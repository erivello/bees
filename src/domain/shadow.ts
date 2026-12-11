import { dimensions, millimetresToMetres, type HiveDimensions, type Point3 } from './dimensions';
import { frameRackExternalSize, frameRackPlacement } from './frame-rack';
import { hiveCentreMetres, hiveExternalSizeMetres } from './hive';
import { REMOVAL_ORDER, removableComponentSizes, restingPositions } from './hive-opening';
import type { ShadowQuality } from './quality';

/**
 * Whether the sun should cast shadows: the active tier asks for them and the
 * sun actually lights the scene. At night the sun intensity is zero, so a
 * shadow pass would redraw an empty map on every frame for nothing.
 */
export function shouldCastShadows(shadowQuality: ShadowQuality, sunIntensity: number): boolean {
  return shadowQuality !== 'none' && sunIntensity > 0;
}

/** An axis-aligned box in scene metres. */
export interface BoundsMetres {
  readonly min: Point3;
  readonly max: Point3;
}

/**
 * The part of the scene that casts shadows: the closed hive, the room a
 * component needs while it is lifted above it, and the row of components set
 * down beside it. The sun's shadow camera is fitted to this box, so the shadow
 * map's pixels go to the hive instead of empty ground and the edges stay sharp.
 */
export function shadowCastersBoundsMetres(
  dimensionsInUse: HiveDimensions = dimensions,
): BoundsMetres {
  const hiveSize = hiveExternalSizeMetres(dimensionsInUse);
  const hiveCentre = hiveCentreMetres(dimensionsInUse);
  const liftHeight = millimetresToMetres(dimensionsInUse.inspection.liftHeight);

  const min = {
    x: hiveCentre.x - hiveSize.length / 2,
    y: 0,
    z: hiveCentre.z - hiveSize.width / 2,
  };
  const max = {
    x: hiveCentre.x + hiveSize.length / 2,
    y: hiveSize.height + liftHeight,
    z: hiveCentre.z + hiveSize.width / 2,
  };

  // The rack stands beside the hive and is always in the scene, so its shadow
  // must fit the sun's shadow camera too.
  const rack = frameRackExternalSize(dimensionsInUse);
  const rackPosition = frameRackPlacement(dimensionsInUse);
  min.x = Math.min(min.x, rackPosition.x - millimetresToMetres(rack.length) / 2);
  max.x = Math.max(max.x, rackPosition.x + millimetresToMetres(rack.length) / 2);
  min.z = Math.min(min.z, rackPosition.z - millimetresToMetres(rack.width) / 2);
  max.z = Math.max(max.z, rackPosition.z + millimetresToMetres(rack.width) / 2);
  max.y = Math.max(max.y, rackPosition.y + millimetresToMetres(rack.height));

  const sizes = removableComponentSizes(dimensionsInUse);
  const resting = restingPositions(dimensionsInUse);

  for (const component of REMOVAL_ORDER) {
    const size = sizes[component];
    const position = resting[component];
    const halfLength = millimetresToMetres(size.length) / 2;
    const halfWidth = millimetresToMetres(size.width) / 2;

    min.x = Math.min(min.x, position.x - halfLength);
    max.x = Math.max(max.x, position.x + halfLength);
    min.z = Math.min(min.z, position.z - halfWidth);
    max.z = Math.max(max.z, position.z + halfWidth);
    max.y = Math.max(max.y, position.y + millimetresToMetres(size.height));
  }

  return { min, max };
}
