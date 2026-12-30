import { InstancedMesh, type DirectionalLight, type Object3D } from 'three';

export interface ShadowUpdates {
  /** Redraws the shadow map on the next draw, for a change the scene graph does not show. */
  invalidate(): void;
  /** Call right before each draw. True when it asked for a new shadow map. */
  update(): boolean;
}

/**
 * Redraws the sun's shadow map only when it would come out different (SPEC
 * §12.1, R16). Drawing every shadow caster again on each frame doubles the
 * vertex work of a comb, while orbiting or holding a frame still moves nothing
 * but the camera.
 *
 * It compares what the shadows depend on with the previous draw: which objects
 * are visible, how many instances they draw, which cast shadows and where everything is, the sun included.
 * Looking at the scene itself, instead of trusting each feature to report its
 * changes, means a new animation cannot leave a stale shadow behind. A shape
 * that moves inside a shader or an instance matrix is not seen here: whoever
 * adds one must call `invalidate()`.
 */
export function createShadowUpdates(scene: Object3D, sun: DirectionalLight): ShadowUpdates {
  sun.shadow.autoUpdate = false;

  // Reused between draws, so checking allocates nothing.
  const previous: number[] = [];
  let length = 0;
  let changed = true;

  function record(value: number): void {
    if (previous[length] !== value) {
      previous[length] = value;
      changed = true;
    }
    length += 1;
  }

  function visit(object: Object3D): void {
    if (!object.visible) {
      return;
    }
    const { position, quaternion, scale } = object;
    record(object.id);
    record(object.castShadow ? 1 : 0);
    record(object instanceof InstancedMesh ? object.count : 1);
    record(position.x);
    record(position.y);
    record(position.z);
    record(quaternion.x);
    record(quaternion.y);
    record(quaternion.z);
    record(quaternion.w);
    record(scale.x);
    record(scale.y);
    record(scale.z);
    for (const child of object.children) {
      visit(child);
    }
  }

  return {
    invalidate(): void {
      changed = true;
    },

    update(): boolean {
      length = 0;
      visit(scene);
      if (previous.length !== length) {
        previous.length = length;
        changed = true;
      }
      const redraw = changed;
      if (redraw) {
        sun.shadow.needsUpdate = true;
      }
      changed = false;
      return redraw;
    },
  };
}
