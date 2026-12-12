import type { Point3 } from './dimensions';

/**
 * The point the depth of field focuses on (SPEC §12.1, R14.a). A frame in hand
 * wins over everything else, because it is what the viewer is looking at; once
 * the frame is put back or hung on the rack the focus falls back to the last
 * removed hive component. Null when neither is present, which switches the
 * effect off.
 */
export function focusTarget<T>(frameInHand: T | null, removedComponent: T | null): T | null {
  return frameInHand ?? removedComponent;
}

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
