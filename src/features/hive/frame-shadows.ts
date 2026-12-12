import { Mesh, type Object3D } from 'three';

/** The pivots a held frame hangs under while it is in the close-up view. */
const HELD_FRAME_PARENTS = new Set(['HeldBroodFrame', 'HeldSuperFrame']);

/**
 * Turns shadow casting on or off for the wooden frames left in the hive (R6).
 * Lower tiers skip their shadows to save the shadow pass, but a frame held in
 * the close-up view keeps its own shadows: it is not "left in the hive".
 */
export function setFrameShadows(root: Object3D, cast: boolean): void {
  root.traverse((object) => {
    if (typeof object.userData.frameNumber !== 'number') {
      return;
    }
    if (object.parent && HELD_FRAME_PARENTS.has(object.parent.name)) {
      return;
    }
    object.traverse((child) => {
      if (child instanceof Mesh) {
        child.castShadow = cast;
      }
    });
  });
}
