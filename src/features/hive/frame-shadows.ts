import { Mesh, type Object3D } from 'three';
import { HELD_FRAME_NODES } from '../../domain/model-contract';

/** Sets shadow casting on one frame and everything hanging from it. */
export function setFrameShadowCasting(frame: Object3D, cast: boolean): void {
  frame.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = cast;
    }
  });
}

/**
 * Turns shadow casting on or off for the wooden frames left in the hive (R6).
 * Lower tiers skip their shadows to save the shadow pass. A held frame is left
 * untouched: it is not "left in the hive", and its setting is applied again when
 * it goes back into its slot.
 */
export function setFrameShadows(root: Object3D, cast: boolean): void {
  root.traverse((object) => {
    if (typeof object.userData.frameNumber !== 'number') {
      return;
    }
    if (object.parent && HELD_FRAME_NODES.has(object.parent.name)) {
      return;
    }
    setFrameShadowCasting(object, cast);
  });
}
