import type { Point3 } from './dimensions';

/**
 * Depth-of-field focus distance (SPEC §12.1). The camera's view direction must
 * be a unit vector; the result is the distance along it from the camera to the
 * plane through the target. A target behind the camera clamps to zero, so the
 * effect never focuses behind the lens.
 */
export function focusDistanceAlongView(
  cameraPosition: Point3,
  viewDirection: Point3,
  target: Point3,
): number {
  const toTarget = {
    x: target.x - cameraPosition.x,
    y: target.y - cameraPosition.y,
    z: target.z - cameraPosition.z,
  };
  const distance =
    toTarget.x * viewDirection.x + toTarget.y * viewDirection.y + toTarget.z * viewDirection.z;

  return Math.max(0, distance);
}
