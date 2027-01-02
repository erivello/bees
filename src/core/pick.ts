import { Raycaster, Vector2, type Camera, type Intersection, type Object3D } from 'three';

/** A raycast that never hits, for objects made pickable through a stand-in. */
export function skipRaycast(): void {}

/** Whether an object is the given ancestor or one of its descendants. */
export function isPartOf(object: Object3D, ancestor: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (current === ancestor) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

/** Where a point of the page falls on the canvas, in normalised device coordinates. */
export function canvasCoordinates(
  clientX: number,
  clientY: number,
  domElement: HTMLElement,
  target: Vector2,
): Vector2 {
  const rect = domElement.getBoundingClientRect();
  return target.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
}

/**
 * Shoots the pointer ray through every given root and returns the nearest hit.
 *
 * The hive, the rack and the tray are picked through the same list, so an
 * object can never be clicked through another one in front of it: the nearest
 * surface wins, whatever root it belongs to (R11).
 */
export class ScenePicker {
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();

  nearest(
    event: PointerEvent,
    camera: Camera,
    domElement: HTMLElement,
    roots: readonly Object3D[],
  ): Intersection | null {
    canvasCoordinates(event.clientX, event.clientY, domElement, this.pointer);
    this.raycaster.setFromCamera(this.pointer, camera);

    const [nearest] = this.raycaster.intersectObjects([...roots], true);
    return nearest ?? null;
  }
}
